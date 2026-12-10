package com.wallet.transfer;

import com.wallet.infra.db.Database;
import com.wallet.infra.tx.TransactionTemplate;
import java.util.Optional;

/**
 * Table {@code accounts (id bigint primary key, owner_id text, balance_cents bigint check (balance_cents >= 0))}.
 * Every method must run inside a transaction.
 */
public class AccountRepository {

	public record Account(long id, String ownerId, long balanceCents) {
	}

	/** {@code select id, owner_id, balance_cents from accounts where id = ? for update}: locks the row until commit. */
	public Optional<Account> findByIdForUpdate(long id) {
		return TransactionTemplate.currentSession().selectForUpdate(id).map(AccountRepository::toAccount);
	}

	/** {@code select id, owner_id, balance_cents from accounts where id = ?}: no lock, last committed value. */
	public Optional<Account> findById(long id) {
		return TransactionTemplate.currentSession().select(id).map(AccountRepository::toAccount);
	}

	/** {@code update accounts set balance_cents = ? where id = ?} (takes the row lock if not held yet). */
	public void updateBalance(long id, long balanceCents) {
		if (TransactionTemplate.currentSession().updateBalance(id, balanceCents) != 1) {
			throw new IllegalStateException("account " + id + " vanished");
		}
	}

	private static Account toAccount(Database.AccountRow row) {
		return new Account(row.id(), row.ownerId(), row.balanceCents());
	}

}
