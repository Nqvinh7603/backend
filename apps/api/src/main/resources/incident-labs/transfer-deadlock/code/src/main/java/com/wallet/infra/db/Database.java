package com.wallet.infra.db;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.BrokenBarrierException;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import java.util.concurrent.locks.Condition;
import java.util.concurrent.locks.ReentrantLock;

/**
 * Lab runtime: an in-memory stand-in for the wallet Postgres database (tables {@code accounts} and {@code transfers});
 * the sandbox has no network. It behaves like Postgres 16 where this incident needs it:
 * <ul>
 * <li>READ COMMITTED: a plain {@code select} sees the last committed balance (plus the session's own writes).</li>
 * <li>{@code select ... for update} and {@code update} take the row lock, held until commit or rollback.</li>
 * <li>A session that has waited {@code deadlock_timeout} for a row lock runs the deadlock check on the wait-for
 * graph. If it closes a cycle it becomes the victim: {@link DeadlockDetectedException} (SQLSTATE 40P01), and the
 * other sessions of the cycle get their lock once the victim rolls back.</li>
 * <li>A lock wait longer than {@code lock_timeout} fails with SQLSTATE 55P03.</li>
 * <li>{@code check (balance_cents >= 0)} on accounts; an aborted transaction rejects statements until rollback.</li>
 * </ul>
 * Every statement costs {@link #ROUND_TRIP_MS} like a round trip on the same network. Read-only.
 * <p>
 * Load tests may call {@link #interleaveFirstLocks(int)}: a chaos hook (like latency injection) that holds each
 * transaction right after its first row lock until N transactions got there, or 150 ms passed. It forces the worst
 * interleaving on purpose instead of waiting for production traffic to hit it by chance.
 */
public class Database {

	public static final long ROUND_TRIP_MS = 2;

	public record AccountRow(long id, String ownerId, long balanceCents) {
	}

	public record TransferRow(long id, long fromAccountId, long toAccountId, long amountCents) {
	}

	private static final class Row {

		final long id;

		final String ownerId;

		long balance;

		Session lockedBy;

		Row(long id, String ownerId, long balance) {
			this.id = id;
			this.ownerId = ownerId;
			this.balance = balance;
		}

		String tuple() {
			return "(" + (id / 64 + 12) + "," + (id % 64 + 1) + ")";
		}

	}

	private final long deadlockTimeoutMs;

	private final long lockTimeoutMs;

	private final ReentrantLock mutex = new ReentrantLock();

	private final Condition lockReleased = mutex.newCondition();

	private final Map<Long, Row> accounts = new HashMap<>();

	private final List<TransferRow> transfers = new ArrayList<>();

	private long nextXid = 99_800;

	private int nextPid = 4_170;

	private long nextTransferId = 7_340_000;

	private int deadlocks;

	private int lockWaits;

	private int lockTimeouts;

	private int lockHolders;

	private int maxLockHolders;

	private int nonAtomicTransfers;

	public Database(long deadlockTimeoutMs, long lockTimeoutMs) {
		this.deadlockTimeoutMs = deadlockTimeoutMs;
		this.lockTimeoutMs = lockTimeoutMs;
	}

	private volatile CyclicBarrier interleave;

	/** Chaos hook for load tests: the next {@code sessions} transactions pause after their first row lock (see above). */
	public void interleaveFirstLocks(int sessions) {
		interleave = sessions > 1 ? new CyclicBarrier(sessions) : null;
	}

	private void afterLock(Session session) {
		CyclicBarrier barrier = interleave;
		if (barrier == null || session.interleaved || session.locked.size() != 1) {
			return;
		}
		session.interleaved = true;
		try {
			barrier.await(150, TimeUnit.MILLISECONDS);
		}
		catch (TimeoutException | BrokenBarrierException e) {
			// Not every transaction reached its first lock (one is waiting for a lock): carry on.
		}
		catch (InterruptedException e) {
			Thread.currentThread().interrupt();
		}
	}

	/** One database transaction (one backend process). Only {@link #begin()} creates them. */
	public final class Session {

		private final long xid;

		private final int pid;

		private final Map<Long, Long> writes = new LinkedHashMap<>();

		private final Set<Long> locked = new LinkedHashSet<>();

		private final List<TransferRow> inserted = new ArrayList<>();

		private Row waitingFor;

		private boolean aborted;

		private boolean finished;

		private boolean interleaved;

		private Session(long xid, int pid) {
			this.xid = xid;
			this.pid = pid;
		}

		/** {@code select id, owner_id, balance_cents from accounts where id = ? for update} */
		public Optional<AccountRow> selectForUpdate(long id) {
			roundTrip();
			Optional<AccountRow> result;
			mutex.lock();
			try {
				Row row = accounts.get(id);
				if (row == null) {
					return Optional.empty();
				}
				acquire(this, row);
				result = Optional.of(view(row));
			}
			finally {
				mutex.unlock();
			}
			afterLock(this);
			return result;
		}

		/** {@code select id, owner_id, balance_cents from accounts where id = ?} (no lock) */
		public Optional<AccountRow> select(long id) {
			roundTrip();
			mutex.lock();
			try {
				Row row = accounts.get(id);
				return row == null ? Optional.empty() : Optional.of(view(row));
			}
			finally {
				mutex.unlock();
			}
		}

		/** {@code update accounts set balance_cents = ? where id = ?}: rows updated (takes the row lock). */
		public int updateBalance(long id, long balanceCents) {
			roundTrip();
			mutex.lock();
			try {
				Row row = accounts.get(id);
				if (row == null) {
					return 0;
				}
				acquire(this, row);
				if (balanceCents < 0) {
					aborted = true;
					throw new IllegalStateException("ERROR: new row for relation \"accounts\" violates check constraint "
							+ "\"accounts_balance_cents_check\" (SQLSTATE 23514)");
				}
				writes.put(id, balanceCents);
			}
			finally {
				mutex.unlock();
			}
			afterLock(this);
			return 1;
		}

		/** {@code insert into transfers (from_account_id, to_account_id, amount_cents) values (?, ?, ?) returning id} */
		public long insertTransfer(long fromAccountId, long toAccountId, long amountCents) {
			roundTrip();
			mutex.lock();
			try {
				if (!writes.containsKey(fromAccountId) || !writes.containsKey(toAccountId)) {
					nonAtomicTransfers++;
				}
				TransferRow row = new TransferRow(nextTransferId++, fromAccountId, toAccountId, amountCents);
				inserted.add(row);
				return row.id();
			}
			finally {
				mutex.unlock();
			}
		}

		private AccountRow view(Row row) {
			return new AccountRow(row.id, row.ownerId, writes.getOrDefault(row.id, row.balance));
		}

		private void roundTrip() {
			if (finished) {
				throw new IllegalStateException("This transaction is already committed or rolled back");
			}
			if (aborted) {
				throw new IllegalStateException(
						"ERROR: current transaction is aborted, commands ignored until end of transaction block (SQLSTATE 25P02)");
			}
			try {
				Thread.sleep(ROUND_TRIP_MS);
			}
			catch (InterruptedException e) {
				Thread.currentThread().interrupt();
				throw new IllegalStateException("interrupted", e);
			}
		}

	}

	public Session begin() {
		mutex.lock();
		try {
			return new Session(nextXid++, nextPid++);
		}
		finally {
			mutex.unlock();
		}
	}

	/** COMMIT. On an aborted transaction Postgres answers ROLLBACK; so does this, and the caller hears about it. */
	public void commit(Session session) {
		mutex.lock();
		try {
			if (session.finished) {
				return;
			}
			if (session.aborted) {
				end(session);
				throw new IllegalStateException("COMMIT of an aborted transaction was rolled back");
			}
			session.writes.forEach((id, balance) -> accounts.get(id).balance = balance);
			transfers.addAll(session.inserted);
			end(session);
		}
		finally {
			mutex.unlock();
		}
	}

	public void rollback(Session session) {
		mutex.lock();
		try {
			if (!session.finished) {
				end(session);
			}
		}
		finally {
			mutex.unlock();
		}
	}

	private void end(Session session) {
		session.finished = true;
		if (!session.locked.isEmpty()) {
			for (long id : session.locked) {
				accounts.get(id).lockedBy = null;
			}
			session.locked.clear();
			lockHolders--;
			lockReleased.signalAll();
		}
	}

	/** Row lock: exclusive, re-entrant for its own transaction, held until the transaction ends. Holds the mutex. */
	private void acquire(Session session, Row row) {
		if (row.lockedBy != null && row.lockedBy != session) {
			lockWaits++;
			session.waitingFor = row;
			long start = System.nanoTime();
			boolean checked = false;
			try {
				while (row.lockedBy != null && row.lockedBy != session) {
					long waited = TimeUnit.NANOSECONDS.toMillis(System.nanoTime() - start);
					if (!checked && waited >= deadlockTimeoutMs) {
						checked = true;
						List<Session> cycle = cycleThrough(session);
						if (cycle != null) {
							deadlocks++;
							session.aborted = true;
							throw new DeadlockDetectedException(describe(cycle, row));
						}
					}
					if (waited >= lockTimeoutMs) {
						lockTimeouts++;
						session.aborted = true;
						throw new PessimisticLockingFailureException("55P03",
								"ERROR: canceling statement due to lock timeout\n  Where: while locking tuple " + row.tuple()
										+ " in relation \"accounts\"");
					}
					long until = checked ? lockTimeoutMs : deadlockTimeoutMs;
					lockReleased.await(Math.max(1, until - waited), TimeUnit.MILLISECONDS);
				}
			}
			catch (InterruptedException e) {
				Thread.currentThread().interrupt();
				session.aborted = true;
				throw new IllegalStateException("ERROR: canceling statement due to user request", e);
			}
			finally {
				session.waitingFor = null;
			}
		}
		if (row.lockedBy == null) {
			if (session.locked.isEmpty()) {
				lockHolders++;
				maxLockHolders = Math.max(maxLockHolders, lockHolders);
			}
			session.locked.add(row.id);
			row.lockedBy = session;
		}
	}

	/** The wait-for cycle that starts and ends at {@code session}, or null. */
	private static List<Session> cycleThrough(Session session) {
		List<Session> path = new ArrayList<>();
		path.add(session);
		Session current = session.waitingFor == null ? null : session.waitingFor.lockedBy;
		while (current != null && path.size() <= 64) {
			if (current == session) {
				return path;
			}
			if (path.contains(current)) {
				return null;
			}
			path.add(current);
			current = current.waitingFor == null ? null : current.waitingFor.lockedBy;
		}
		return null;
	}

	private static String describe(List<Session> cycle, Row row) {
		StringBuilder detail = new StringBuilder("ERROR: deadlock detected\n  Detail: ");
		for (int i = 0; i < cycle.size(); i++) {
			Session waiter = cycle.get(i);
			Session holder = cycle.get((i + 1) % cycle.size());
			detail.append(i == 0 ? "" : "\n")
				.append("Process ")
				.append(waiter.pid)
				.append(" waits for ShareLock on transaction ")
				.append(holder.xid)
				.append("; blocked by process ")
				.append(holder.pid)
				.append('.');
		}
		return detail.append("\n  Hint: See server log for query details.\n  Where: while locking tuple ")
			.append(row.tuple())
			.append(" in relation \"accounts\"")
			.toString();
	}

	// ---- for setting up data and for ops dashboards ----

	public void createAccount(long id, String ownerId, long balanceCents) {
		mutex.lock();
		try {
			accounts.put(id, new Row(id, ownerId, balanceCents));
		}
		finally {
			mutex.unlock();
		}
	}

	/** Committed balance, or null for an unknown account. */
	public Long balanceOf(long id) {
		mutex.lock();
		try {
			Row row = accounts.get(id);
			return row == null ? null : row.balance;
		}
		finally {
			mutex.unlock();
		}
	}

	public List<TransferRow> transfers() {
		mutex.lock();
		try {
			return List.copyOf(transfers);
		}
		finally {
			mutex.unlock();
		}
	}

	/** pg_stat_database.deadlocks */
	public int deadlocksDetected() {
		return stat(() -> deadlocks);
	}

	/** Statements that had to wait for a row lock (log_lock_waits). */
	public int lockWaits() {
		return stat(() -> lockWaits);
	}

	public int lockTimeouts() {
		return stat(() -> lockTimeouts);
	}

	/** Transactions holding at least one row lock right now. */
	public int activeLockHolders() {
		return stat(() -> lockHolders);
	}

	/** The most transactions that held row locks at the same time. */
	public int maxConcurrentLockHolders() {
		return stat(() -> maxLockHolders);
	}

	/** Transfers rows inserted by a transaction that did not update both balances itself. */
	public int nonAtomicTransfers() {
		return stat(() -> nonAtomicTransfers);
	}

	private int stat(java.util.function.IntSupplier value) {
		mutex.lock();
		try {
			return value.getAsInt();
		}
		finally {
			mutex.unlock();
		}
	}

}
