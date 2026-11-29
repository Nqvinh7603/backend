package miniwallet.wallet;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.atomic.AtomicLong;
import java.util.function.BiConsumer;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

/** Ví trong bộ nhớ (phần DB đã làm ở phase 1–2). Mỗi lần số dư đổi thì báo cho các listener (SSE). */
@Component
public class Wallet {

	public record Account(long id, String owner, BigDecimal balance) {
	}

	private final Map<Long, Account> accounts = new ConcurrentHashMap<>();
	private final AtomicLong ids = new AtomicLong();
	private final List<BiConsumer<Long, BigDecimal>> listeners = new CopyOnWriteArrayList<>();

	public Account open(String owner, BigDecimal opening) {
		long id = ids.incrementAndGet();
		Account account = new Account(id, owner, opening);
		accounts.put(id, account);
		return account;
	}

	public Account find(long id) {
		Account account = accounts.get(id);
		if (account == null) {
			throw new ResponseStatusException(HttpStatus.NOT_FOUND, "account " + id + " not found");
		}
		return account;
	}

	/** Chỉ chủ tài khoản: khác chủ là 403, kể cả khi biết đúng id (chặn IDOR). */
	public Account findOwned(long id, String user) {
		Account account = find(id);
		if (!account.owner().equals(user)) {
			throw new ResponseStatusException(HttpStatus.FORBIDDEN, "not your account");
		}
		return account;
	}

	public void transfer(String user, long fromId, long toId, BigDecimal amount) {
		findOwned(fromId, user);
		find(toId);
		List<Account> changed = new ArrayList<>();
		synchronized (this) {
			Account from = find(fromId);
			Account to = find(toId);
			if (from.balance().compareTo(amount) < 0) {
				throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_CONTENT, "insufficient funds");
			}
			changed.add(new Account(from.id(), from.owner(), from.balance().subtract(amount)));
			changed.add(new Account(to.id(), to.owner(), to.balance().add(amount)));
			changed.forEach(account -> accounts.put(account.id(), account));
		}
		changed.forEach(account -> listeners.forEach(listener -> listener.accept(account.id(), account.balance())));
	}

	public Runnable onBalanceChange(BiConsumer<Long, BigDecimal> listener) {
		listeners.add(listener);
		return () -> listeners.remove(listener);
	}
}
