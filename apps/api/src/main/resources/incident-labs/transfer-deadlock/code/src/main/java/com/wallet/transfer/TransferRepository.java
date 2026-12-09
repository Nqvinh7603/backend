package com.wallet.transfer;

import com.wallet.infra.tx.TransactionTemplate;

/** Table {@code transfers}, the ledger of completed transfers. Every method must run inside a transaction. */
public class TransferRepository {

	/** {@code insert into transfers (from_account_id, to_account_id, amount_cents) values (?, ?, ?) returning id} */
	public long insert(long fromAccountId, long toAccountId, long amountCents) {
		return TransactionTemplate.currentSession().insertTransfer(fromAccountId, toAccountId, amountCents);
	}

}
