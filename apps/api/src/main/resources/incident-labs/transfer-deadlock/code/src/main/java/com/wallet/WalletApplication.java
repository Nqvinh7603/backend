package com.wallet;

import com.wallet.infra.db.Database;
import com.wallet.infra.tx.TransactionTemplate;
import com.wallet.transfer.AccountRepository;
import com.wallet.transfer.TransferController;
import com.wallet.transfer.TransferRepository;
import com.wallet.transfer.TransferService;

/**
 * Wiring of wallet-service, as Spring would do it. Postgres settings are owned by the DBA:
 *
 * <pre>
 * deadlock_timeout = 1s       # postgresql.conf: a lock waiter sleeps this long, then runs the deadlock check
 * lock_timeout = 5s           # ALTER ROLE wallet_app SET lock_timeout = '5s'
 * default_transaction_isolation = 'read committed'
 * </pre>
 * The lab runtime scales both timeouts down (100 ms, 2 s) so that verify finishes in seconds. Read-only.
 */
public final class WalletApplication {

	public static final long DEADLOCK_TIMEOUT_MS = 100;

	public static final long LOCK_TIMEOUT_MS = 2000;

	public record Running(Database database, TransferController controller) {
	}

	private WalletApplication() {
	}

	public static Running start() {
		Database database = new Database(DEADLOCK_TIMEOUT_MS, LOCK_TIMEOUT_MS);
		TransactionTemplate tx = new TransactionTemplate(database);
		TransferService service = new TransferService(tx, new AccountRepository(), new TransferRepository());
		return new Running(database, new TransferController(service));
	}

}
