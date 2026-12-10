package com.wallet.infra.db;

/**
 * Lab runtime: stand-in for Spring's {@code PessimisticLockingFailureException} (the JDBC driver's
 * {@code PSQLException} translated by {@code SQLErrorCodeSQLExceptionTranslator}). The transaction is aborted and must
 * be rolled back. {@code sqlState}: 55P03 lock_not_available, 40P01 deadlock_detected.
 */
public class PessimisticLockingFailureException extends RuntimeException {

	private final String sqlState;

	public PessimisticLockingFailureException(String sqlState, String message) {
		super(message);
		this.sqlState = sqlState;
	}

	public String sqlState() {
		return sqlState;
	}

}
