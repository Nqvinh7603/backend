package com.shop.infra.db;

import java.util.concurrent.Semaphore;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLong;

/**
 * Lab runtime: a small stand-in for HikariCP (the sandbox has no network, so there is no real Postgres).
 * Same contract as Hikari: at most {@code maximumPoolSize} connections are lent out; a caller that cannot get one
 * within {@code connectionTimeoutMs} gets {@link ConnectionTimeoutException}. Read-only: the pool is sized by ops,
 * not by the service.
 */
public class ConnectionPool {

	private final String name;

	private final int maximumPoolSize;

	private final long connectionTimeoutMs;

	private final Database database;

	private final Semaphore permits;

	private final AtomicInteger pending = new AtomicInteger();

	private final AtomicLong maxHoldMs = new AtomicLong();

	private final AtomicInteger timeouts = new AtomicInteger();

	public ConnectionPool(String name, int maximumPoolSize, long connectionTimeoutMs, Database database) {
		this.name = name;
		this.maximumPoolSize = maximumPoolSize;
		this.connectionTimeoutMs = connectionTimeoutMs;
		this.database = database;
		this.permits = new Semaphore(maximumPoolSize, true);
	}

	public Connection getConnection() {
		pending.incrementAndGet();
		try {
			if (!permits.tryAcquire(connectionTimeoutMs, TimeUnit.MILLISECONDS)) {
				timeouts.incrementAndGet();
				throw new ConnectionTimeoutException(name + " - Connection is not available, request timed out after "
						+ connectionTimeoutMs + "ms (total=" + maximumPoolSize + ", active=" + active() + ", idle="
						+ (maximumPoolSize - active()) + ", waiting=" + (pending.get() - 1) + ")");
			}
		}
		catch (InterruptedException e) {
			Thread.currentThread().interrupt();
			throw new ConnectionTimeoutException(name + " - Interrupted during connection acquisition");
		}
		finally {
			pending.decrementAndGet();
		}
		return new Connection(this);
	}

	public int active() {
		return maximumPoolSize - permits.availablePermits();
	}

	public int pending() {
		return pending.get();
	}

	public long maxHoldMs() {
		return maxHoldMs.get();
	}

	public int timeouts() {
		return timeouts.get();
	}

	public int maximumPoolSize() {
		return maximumPoolSize;
	}

	Database database() {
		return database;
	}

	void release(long heldMs) {
		maxHoldMs.accumulateAndGet(heldMs, Math::max);
		permits.release();
	}

	/** A connection lent by the pool. Only the pool creates them; close() gives it back. */
	public static final class Connection implements AutoCloseable {

		private final ConnectionPool pool;

		private final long acquiredAt = System.nanoTime();

		private boolean closed;

		private Connection(ConnectionPool pool) {
			this.pool = pool;
		}

		/** Runs one SQL statement against the database (each one costs a network round trip). */
		public <T> T execute(String sql, java.util.function.Function<Database, T> statement) {
			if (closed) {
				throw new IllegalStateException("Connection is closed");
			}
			return pool.database().run(this, sql, statement);
		}

		boolean belongsTo(ConnectionPool other) {
			return pool == other;
		}

		@Override
		public void close() {
			if (!closed) {
				closed = true;
				pool.release(TimeUnit.NANOSECONDS.toMillis(System.nanoTime() - acquiredAt));
			}
		}

	}

}
