package miniwallet.wallet;

import java.math.BigDecimal;
import java.util.List;
import miniwallet.wallet.account.Account;
import miniwallet.wallet.account.AccountRepository;
import miniwallet.wallet.transfer.LedgerEntry;
import miniwallet.wallet.transfer.LedgerEntryRepository;
import miniwallet.wallet.transfer.Transfer;
import miniwallet.wallet.transfer.TransferRepository;
import org.springframework.stereotype.Service;

@Service
public class WalletService {

	private final AccountRepository accounts;
	private final TransferRepository transfers;
	private final LedgerEntryRepository ledger;

	public WalletService(AccountRepository accounts, TransferRepository transfers, LedgerEntryRepository ledger) {
		this.accounts = accounts;
		this.transfers = transfers;
		this.ledger = ledger;
	}

	public Account open(String owner, BigDecimal openingBalance) {
		throw new UnsupportedOperationException("TODO(lab thiet-ke-rest-api-spring-boot): open");
	}

	/** Ném WalletException.accountNotFound khi không có. */
	public Account account(long id) {
		throw new UnsupportedOperationException("TODO(lab thiet-ke-rest-api-spring-boot): account");
	}

	/**
	 * TODO(labs transaction-isolation-locking, orm-va-jpa-phan-2): một transaction; khoá hai account theo thứ tự id;
	 * thiếu tiền ném WalletException.insufficientFunds; lưu Transfer và hai LedgerEntry (-amount, +amount).
	 */
	public Transfer transfer(long fromId, long toId, BigDecimal amount) {
		throw new UnsupportedOperationException("TODO: transfer");
	}

	/** Lịch sử mới nhất trước; beforeId null là trang đầu. */
	public List<LedgerEntry> history(long accountId, Long beforeId, int limit) {
		throw new UnsupportedOperationException("TODO(lab database-phan-3): history");
	}
}
