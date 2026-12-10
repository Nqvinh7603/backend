package com.wallet.infra.tx;

import com.wallet.infra.db.Database;
import java.util.function.Supplier;

/**
 * Lab runtime: the same idea as Spring's {@code TransactionTemplate} / {@code @Transactional} (READ COMMITTED, the
 * Postgres default). {@link #execute} begins one database transaction, binds it to the current thread for the whole
 * callback (repositories pick it up with {@link #currentSession()}), commits when the callback returns and rolls back
 * when it throws. Row locks taken inside are held until that commit or rollback. Read-only.
 */
public class TransactionTemplate {

	private static final ThreadLocal<Database.Session> CURRENT = new ThreadLocal<>();

	private final Database database;

	public TransactionTemplate(Database database) {
		this.database = database;
	}

	public <T> T execute(Supplier<T> callback) {
		if (CURRENT.get() != null) {
			// Propagation REQUIRED: join the transaction already bound to this thread.
			return callback.get();
		}
		Database.Session session = database.begin();
		CURRENT.set(session);
		T result;
		try {
			result = callback.get();
		}
		catch (RuntimeException | Error e) {
			database.rollback(session);
			throw e;
		}
		finally {
			CURRENT.remove();
		}
		database.commit(session);
		return result;
	}

	/** The transaction bound to this thread. */
	public static Database.Session currentSession() {
		Database.Session session = CURRENT.get();
		if (session == null) {
			throw new IllegalStateException("No transaction bound to this thread: call inside TransactionTemplate.execute");
		}
		return session;
	}

}
