package miniwallet.core;

import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicLong;
import miniwallet.core.fee.Tier;

/**
 * Chuyển tiền trong bộ nhớ. Người gửi trả số tiền cộng phí theo hạng; phí vào tài khoản FEE.
 * An toàn khi nhiều thread gọi: khoá các tài khoản liên quan theo thứ tự id nên không deadlock.
 */
public final class TransferService {

	public static final String FEE_ACCOUNT = "FEE";

	private final Map<String, Account> accounts = new ConcurrentHashMap<>();
	private final AtomicLong transferIds = new AtomicLong(); // gợi ý: id lần chuyển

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

	/**
	 * Chuyển amount từ fromId sang toId, người gửi trả thêm phí theo hạng (vào FEE). Trả id lần chuyển.
	 * TODO(labs exception-trong-java, ke-thua-dong-goi-va-da-hinh, race-condition-volatile-deadlock):
	 * kiểm tra hết rồi mới sửa (InvalidAmount, SameAccount, AccountNotFound, InsufficientFunds kể cả phí);
	 * an toàn khi 16 thread cùng gọi, không deadlock (khoá theo thứ tự id).
	 */
	public long transfer(String fromId, String toId, Money amount) {
		throw new UnsupportedOperationException("TODO: transfer");
	}
}
