package miniwallet.wallet;

import java.math.BigDecimal;
import java.util.List;
import miniwallet.wallet.account.Account;
import miniwallet.wallet.account.AccountRepository;
import miniwallet.wallet.outbox.Outbox;
import miniwallet.wallet.reliability.BalanceCache;
import miniwallet.wallet.transfer.LedgerEntry;
import miniwallet.wallet.transfer.LedgerEntryRepository;
import miniwallet.wallet.transfer.Transfer;
import miniwallet.wallet.transfer.TransferRepository;
import org.springframework.data.domain.Limit;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class WalletService {

	private final AccountRepository accounts;
	private final TransferRepository transfers;
	private final LedgerEntryRepository ledger;
	private final Outbox outbox;
	private final BalanceCache cache;

	public WalletService(AccountRepository accounts, TransferRepository transfers, LedgerEntryRepository ledger, Outbox outbox, BalanceCache cache) {
		this.accounts = accounts;
		this.transfers = transfers;
		this.ledger = ledger;
		this.outbox = outbox;
		this.cache = cache;
	}

	/** Cache-aside: Redis trước, trượt thì đọc DB rồi nạp cache. */
	public String balance(long id) {
		return cache.get(id).orElseGet(() -> {
			String balance = account(id).getBalance().toPlainString();
			cache.put(id, balance);
			return balance;
		});
	}

	@Transactional
	public Account open(String owner, BigDecimal openingBalance) {
		return accounts.save(new Account(owner, openingBalance));
	}

	@Transactional(readOnly = true)
	public Account account(long id) {
		return accounts.findById(id).orElseThrow(() -> WalletException.accountNotFound(id));
	}

	/**
	 * Khoá hai dòng account theo thứ tự id (SELECT ... FOR UPDATE): hai lệnh ngược chiều không deadlock,
	 * và lệnh thứ hai đọc số dư sau khi lệnh thứ nhất commit nên không lost update.
	 */
	@Transactional
	public Transfer transfer(long fromId, long toId, BigDecimal amount) {
		if (fromId == toId) {
			throw WalletException.sameAccount();
		}
		long first = Math.min(fromId, toId);
		long second = Math.max(fromId, toId);
		Account a = accounts.lockById(first).orElseThrow(() -> WalletException.accountNotFound(first));
		Account b = accounts.lockById(second).orElseThrow(() -> WalletException.accountNotFound(second));
		Account from = a.getId() == fromId ? a : b;
		Account to = from == a ? b : a;
		if (from.getBalance().compareTo(amount) < 0) {
			throw WalletException.insufficientFunds(fromId);
		}
		from.debit(amount);
		to.credit(amount);
		Transfer transfer = transfers.save(new Transfer(fromId, toId, amount));
		ledger.save(new LedgerEntry(fromId, transfer.getId(), amount.negate(), from.getBalance()));
		ledger.save(new LedgerEntry(toId, transfer.getId(), amount, to.getBalance()));
		outbox.add(transfer.getId(), "TransferCompleted",
				"{\"transferId\":%d,\"fromAccountId\":%d,\"toAccountId\":%d,\"amount\":\"%s\"}".formatted(transfer.getId(), fromId, toId, amount.toPlainString()));
		cache.evictAfterCommit(fromId, toId);
		return transfer;
	}

	@Transactional(readOnly = true)
	public List<LedgerEntry> history(long accountId, Long beforeId, int limit) {
		account(accountId);
		return ledger.findByAccountIdAndIdLessThanOrderByIdDesc(accountId, beforeId == null ? Long.MAX_VALUE : beforeId, Limit.of(limit));
	}
}
