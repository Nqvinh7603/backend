package com.wallet.transfer;

import com.wallet.infra.tx.TransactionTemplate;

/**
 * Moves money between two wallet accounts. Contract: either both balances change and a transfers row is written, or
 * nothing changes. Balances never go negative, the total amount of money never changes, and a transfer to the same
 * account is rejected.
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
			// No explicit lock: the UPDATEs lock the rows anyway, in id order.
			AccountRepository.Account from = accounts.findById(fromAccountId)
				.orElseThrow(() -> new AccountNotFoundException(fromAccountId));
			AccountRepository.Account to = accounts.findById(toAccountId)
				.orElseThrow(() -> new AccountNotFoundException(toAccountId));

			if (from.balanceCents() < amountCents) {
				throw new InsufficientFundsException(from.id(), from.balanceCents(), amountCents);
			}
			if (from.id() < to.id()) {
				accounts.updateBalance(from.id(), from.balanceCents() - amountCents);
				accounts.updateBalance(to.id(), to.balanceCents() + amountCents);
			}
			else {
				accounts.updateBalance(to.id(), to.balanceCents() + amountCents);
				accounts.updateBalance(from.id(), from.balanceCents() - amountCents);
			}
			return transfers.insert(from.id(), to.id(), amountCents);
		});
	}

}
