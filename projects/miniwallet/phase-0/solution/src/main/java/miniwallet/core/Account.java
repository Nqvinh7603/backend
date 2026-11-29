package miniwallet.core;

import java.util.ArrayList;
import java.util.List;
import miniwallet.core.fee.Tier;

/**
 * Tài khoản trong bộ nhớ. Bất biến: balance == số dư mở + tổng entries. Sổ cái chỉ đổi qua debit/credit,
 * entries() trả bản sao không sửa được. Không tự đồng bộ: TransferService giữ khoá.
 */
public final class Account {

	private final String id;
	private final Tier tier;
	private final Money opening;
	private final List<LedgerEntry> entries = new ArrayList<>();
	private Money balance;

	public Account(String id, Tier tier, Money opening) {
		this.id = id;
		this.tier = tier;
		this.opening = opening;
		this.balance = opening;
	}

	public String id() {
		return id;
	}

	public Tier tier() {
		return tier;
	}

	public Money balance() {
		return balance;
	}

	public List<LedgerEntry> entries() {
		return List.copyOf(entries);
	}

	/** Số dư tính lại từ sổ cái, để so với balance. */
	public Money ledgerBalance() {
		Money sum = opening;
		for (LedgerEntry entry : entries) {
			sum = sum.plus(entry.amount());
		}
		return sum;
	}

	void debit(long transferId, Money amount) {
		if (balance.isLessThan(amount)) {
			throw new InsufficientFundsException(id, balance, amount);
		}
		balance = balance.minus(amount);
		entries.add(new LedgerEntry(transferId, id, amount.negate()));
	}

	void credit(long transferId, Money amount) {
		balance = balance.plus(amount);
		entries.add(new LedgerEntry(transferId, id, amount));
	}
}
