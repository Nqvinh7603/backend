package miniwallet.core;

import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicLong;
import java.util.function.LongSupplier;
import java.util.stream.Stream;
import miniwallet.core.fee.Tier;

/**
 * Chuyển tiền trong bộ nhớ. Người gửi trả số tiền cộng phí theo hạng; phí vào tài khoản FEE.
 * An toàn khi nhiều thread gọi: khoá các tài khoản liên quan theo thứ tự id nên không deadlock.
 */
public final class TransferService {

	public static final String FEE_ACCOUNT = "FEE";

	private final Map<String, Account> accounts = new ConcurrentHashMap<>();
	private final AtomicLong transferIds = new AtomicLong();

	public TransferService() {
		accounts.put(FEE_ACCOUNT, new Account(FEE_ACCOUNT, Tier.VIP, Money.vnd(0)));
	}

	public Account open(String id, Tier tier, Money opening) {
		Account account = new Account(id, tier, opening);
		if (accounts.putIfAbsent(id, account) != null) {
			throw new IllegalArgumentException("account " + id + " already exists");
		}
		return account;
	}

	public Account account(String id) {
		Account account = accounts.get(id);
		if (account == null) {
			throw new AccountNotFoundException(id);
		}
		return account;
	}

	public Money balance(String id) {
		Account account = account(id);
		synchronized (account) {
			return account.balance();
		}
	}

	/** Tổng tiền của mọi tài khoản, kể cả FEE: không đổi sau bất kỳ số lần chuyển nào. */
	public Money total() {
		Money sum = Money.vnd(0);
		for (Account account : accounts.values()) {
			sum = sum.plus(balance(account.id()));
		}
		return sum;
	}

	/** Kiểm tra hết rồi mới sửa: lỗi nào cũng để số dư và sổ cái như cũ. Trả id lần chuyển. */
	public long transfer(String fromId, String toId, Money amount) {
		if (!amount.isPositive()) {
			throw new InvalidAmountException(amount);
		}
		if (fromId.equals(toId)) {
			throw new SameAccountException(fromId);
		}
		Account from = account(fromId);
		Account to = account(toId);
		Account fee = account(FEE_ACCOUNT);
		Money charge = from.tier().policy().feeFor(amount);
		List<Account> locked = Stream.of(from, to, fee).distinct().sorted(Comparator.comparing(Account::id)).toList();
		return withLocks(locked, 0, () -> {
			Money needed = amount.plus(charge);
			if (from.balance().isLessThan(needed)) {
				throw new InsufficientFundsException(fromId, from.balance(), needed);
			}
			long id = transferIds.incrementAndGet();
			from.debit(id, needed);
			to.credit(id, amount);
			if (charge.isPositive()) {
				fee.credit(id, charge);
			}
			return id;
		});
	}

	private static long withLocks(List<Account> accounts, int index, LongSupplier body) {
		if (index == accounts.size()) {
			return body.getAsLong();
		}
		synchronized (accounts.get(index)) {
			return withLocks(accounts, index + 1, body);
		}
	}
}
