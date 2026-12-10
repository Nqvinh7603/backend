package com.wallet.transfer;

import com.wallet.infra.tx.TransactionTemplate;

/**
 * Moves money between two wallet accounts. Contract: either both balances change and a transfers row is written, or
 * nothing changes. Balances never go negative, the total amount of money never changes, and a transfer to the same
 * account is rejected.
 *
 * Fix (INC-2418): the row locks used to be taken in argument order (source, then destination), so A→B and B→A
 * running together locked the same two rows in opposite order and deadlocked. Every transaction that locks several
 * accounts now locks them in one global order, ascending id, whatever the direction of the transfer: two
 * transfers on the same pair queue up on the lower id instead of each holding the row the other needs.
 */
public class TransferService {

	public static class InsufficientFundsException extends RuntimeException {

		public InsufficientFundsException(long accountId, long balanceCents, long amountCents) {
			super("Insufficient funds on account " + accountId + ": balance " + balanceCents + ", needed " + amountCents);
		}

	}

	public static class AccountNotFoundException extends RuntimeException {

		public AccountNotFoundException(long accountId) {
			super("Account not found: " + accountId);
		}

	}

	private final TransactionTemplate tx;

	private final AccountRepository accounts;

	private final TransferRepository transfers;

	public TransferService(TransactionTemplate tx, AccountRepository accounts, TransferRepository transfers) {
		this.tx = tx;
		this.accounts = accounts;
		this.transfers = transfers;
	}

	/** @return the id of the transfers row */
	public long transfer(long fromAccountId, long toAccountId, long amountCents) {
		if (fromAccountId == toAccountId) {
			throw new IllegalArgumentException("Cannot transfer to the same account");
		}
		if (amountCents <= 0) {
			throw new IllegalArgumentException("Amount must be positive");
		}
		return tx.execute(() -> {
			// Lock both rows in ascending id order, never in argument order.
			long firstId = Math.min(fromAccountId, toAccountId);
			long secondId = Math.max(fromAccountId, toAccountId);
			AccountRepository.Account first = accounts.findByIdForUpdate(firstId)
				.orElseThrow(() -> new AccountNotFoundException(firstId));
			AccountRepository.Account second = accounts.findByIdForUpdate(secondId)
				.orElseThrow(() -> new AccountNotFoundException(secondId));
			AccountRepository.Account from = first.id() == fromAccountId ? first : second;
			AccountRepository.Account to = first.id() == fromAccountId ? second : first;

			if (from.balanceCents() < amountCents) {
				throw new InsufficientFundsException(from.id(), from.balanceCents(), amountCents);
			}
			accounts.updateBalance(from.id(), from.balanceCents() - amountCents);
			accounts.updateBalance(to.id(), to.balanceCents() + amountCents);
			return transfers.insert(from.id(), to.id(), amountCents);
		});
	}

}
