package com.wallet.transfer;

import com.wallet.infra.tx.TransactionTemplate;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.locks.ReentrantLock;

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

	private final ConcurrentHashMap<String, ReentrantLock> pairLocks = new ConcurrentHashMap<>();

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
		// A→B and B→A share one lock, so they can never run at the same time.
		String pair = Math.min(fromAccountId, toAccountId) + ":" + Math.max(fromAccountId, toAccountId);
		ReentrantLock lock = pairLocks.computeIfAbsent(pair, k -> new ReentrantLock());
		lock.lock();
		try {
			return doTransfer(fromAccountId, toAccountId, amountCents);
		}
		finally {
			lock.unlock();
		}
	}

	private long doTransfer(long fromAccountId, long toAccountId, long amountCents) {
		return tx.execute(() -> {
			// Lock both rows so that nobody changes the balances between our read and our write.
			AccountRepository.Account from = accounts.findByIdForUpdate(fromAccountId)
				.orElseThrow(() -> new AccountNotFoundException(fromAccountId));
			AccountRepository.Account to = accounts.findByIdForUpdate(toAccountId)
				.orElseThrow(() -> new AccountNotFoundException(toAccountId));

			if (from.balanceCents() < amountCents) {
				throw new InsufficientFundsException(from.id(), from.balanceCents(), amountCents);
			}
			accounts.updateBalance(from.id(), from.balanceCents() - amountCents);
			accounts.updateBalance(to.id(), to.balanceCents() + amountCents);
			return transfers.insert(from.id(), to.id(), amountCents);
		});
	}

}
