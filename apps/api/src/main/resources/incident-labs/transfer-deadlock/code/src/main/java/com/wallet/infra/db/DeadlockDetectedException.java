package com.wallet.infra.db;

/**
 * Lab runtime: what Spring throws for SQLSTATE 40P01 ({@code CannotAcquireLockException} wrapping
 * {@code PSQLException: ERROR: deadlock detected}). Postgres picked this transaction as the deadlock victim and
 * aborted it; the other transaction of the cycle carries on once this one rolls back.
 */
public class DeadlockDetectedException extends PessimisticLockingFailureException {

	public DeadlockDetectedException(String message) {
		super("40P01", message);
	}

}
