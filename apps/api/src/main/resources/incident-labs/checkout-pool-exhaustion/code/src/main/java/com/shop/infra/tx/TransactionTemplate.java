package com.shop.infra.tx;

import com.shop.infra.db.ConnectionPool;
import java.util.function.Supplier;

/**
 * Lab runtime: the same idea as Spring's {@code TransactionTemplate} / {@code @Transactional}. {@link #execute} borrows
 * one connection from the pool, binds it to the current thread for the whole callback (repositories pick it up with
 * {@link #currentConnection()}), and gives it back when the callback returns or throws. The connection is held for
 * the callback's entire duration, whatever the callback does. Read-only.
 */
public class TransactionTemplate {

	private static final ThreadLocal<ConnectionPool.Connection> CURRENT = new ThreadLocal<>();

	private final ConnectionPool pool;

	public TransactionTemplate(ConnectionPool pool) {
		this.pool = pool;
	}

	public <T> T execute(Supplier<T> callback) {
		if (CURRENT.get() != null) {
			// Propagation REQUIRED: join the transaction already bound to this thread.
			return callback.get();
		}
		try (ConnectionPool.Connection connection = pool.getConnection()) {
			CURRENT.set(connection);
			try {
				return callback.get();
			}
			finally {
				CURRENT.remove();
			}
		}
	}

	/** The connection of the transaction bound to this thread. */
	public static ConnectionPool.Connection currentConnection() {
		ConnectionPool.Connection connection = CURRENT.get();
		if (connection == null) {
			throw new IllegalStateException("No transaction bound to this thread: call inside TransactionTemplate.execute");
		}
		return connection;
	}

}
