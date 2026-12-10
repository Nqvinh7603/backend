import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.io.PrintStream;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Map;
import java.util.TreeMap;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Phaser;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLongArray;
import java.util.HexFormat;

/**
 * Hidden verification harness of transfer-deadlock. One check per JVM: stdin is "<check>\n<nonce>\n".
 * Prints exactly one line "@@CHECK <check> PASS|FAIL <token> <detail>" (token = sha256(nonce:check:STATUS), see
 * VerifyGrader). The nonce is read before any lab class is touched and lives only in main's locals.
 */
public class Main {

	record Outcome(boolean pass, String detail) {
	}

	public static void main(String[] args) throws Exception {
		BufferedReader stdin = new BufferedReader(new InputStreamReader(System.in, StandardCharsets.UTF_8));
		String check = String.valueOf(stdin.readLine()).strip();
		String nonce = String.valueOf(stdin.readLine()).strip();
		PrintStream out = System.out;
		Outcome outcome;
		try {
			outcome = switch (check) {
				case "functional" -> functional();
				case "opposite-transfers" -> oppositeTransfers();
				case "parallelism" -> parallelism();
				default -> new Outcome(false, "unknown check " + check);
			};
		}
		catch (Throwable t) {
			outcome = new Outcome(false, "Unexpected " + t);
		}
		out.println("@@CHECK " + check + " " + (outcome.pass() ? "PASS" : "FAIL") + " "
				+ token(nonce, check, outcome.pass()) + " " + outcome.detail().replace('\n', ' '));
		out.flush();
		Runtime.getRuntime().halt(0);
	}

	static String token(String nonce, String check, boolean pass) throws Exception {
		byte[] digest = MessageDigest.getInstance("SHA-256")
			.digest((nonce + ":" + check + ":" + (pass ? "PASS" : "FAIL")).getBytes(StandardCharsets.UTF_8));
		return HexFormat.of().formatHex(digest, 0, 12);
	}

	static TransferController.HttpResponse post(WalletApplication.Running app, long from, long to, long amount) {
		return app.controller().post(new TransferController.TransferRequest(from, to, amount));
	}

	static String balances(Database db, long... ids) {
		StringBuilder s = new StringBuilder();
		for (long id : ids) {
			s.append(s.isEmpty() ? "" : ", ").append(id).append('=').append(db.balanceOf(id));
		}
		return s.toString();
	}

	static boolean balancesAre(Database db, long[] ids, long[] expected) {
		for (int i = 0; i < ids.length; i++) {
			Long actual = db.balanceOf(ids[i]);
			if (actual == null || actual != expected[i]) {
				return false;
			}
		}
		return true;
	}

	static Outcome functional() {
		WalletApplication.Running app = WalletApplication.start();
		Database db = app.database();
		db.createAccount(1, "alice", 10_000);
		db.createAccount(2, "bob", 5_000);
		db.createAccount(3, "carol", 0);
		long[] ids = { 1, 2, 3 };

		TransferController.HttpResponse r = post(app, 1, 2, 3_000);
		if (r.status() != 200 || r.transferId() == null) {
			return new Outcome(false, "1 → 2 of 3000: expected 200, got " + r.status() + " " + r.error());
		}
		if (!balancesAre(db, ids, new long[] { 7_000, 8_000, 0 })) {
			return new Outcome(false, "1 → 2 of 3000: expected balances 1=7000, 2=8000, got " + balances(db, ids));
		}
		r = post(app, 2, 1, 500);
		if (r.status() != 200 || !balancesAre(db, ids, new long[] { 7_500, 7_500, 0 })) {
			return new Outcome(false, "2 → 1 of 500: expected 200 and 1=7500, 2=7500, got " + r.status() + " with "
					+ balances(db, ids));
		}
		r = post(app, 3, 1, 1);
		if (r.status() != 422) {
			return new Outcome(false, "insufficient funds (3 → 1 from a zero balance): expected 422, got " + r.status());
		}
		r = post(app, 1, 1, 100);
		if (r.status() != 400) {
			return new Outcome(false, "transfer to the same account: expected 400, got " + r.status());
		}
		r = post(app, 1, 2, 0);
		if (r.status() != 400) {
			return new Outcome(false, "amount 0: expected 400, got " + r.status());
		}
		r = post(app, 1, 999, 100);
		TransferController.HttpResponse r2 = post(app, 999, 1, 100);
		if (r.status() != 404 || r2.status() != 404) {
			return new Outcome(false, "unknown account: expected 404 both ways, got " + r.status() + " and " + r2.status());
		}
		if (!balancesAre(db, ids, new long[] { 7_500, 7_500, 0 }) || db.transfers().size() != 2) {
			return new Outcome(false, "rejected transfers must change nothing: balances " + balances(db, ids) + ", "
					+ db.transfers().size() + " transfers rows (expected 2)");
		}
		if (db.nonAtomicTransfers() > 0) {
			return new Outcome(false, "a transfers row was written by a transaction that did not update both balances");
		}
		if (db.activeLockHolders() != 0) {
			return new Outcome(false, db.activeLockHolders() + " transaction(s) still hold row locks");
		}
		return new Outcome(true, "1 → 2 and 2 → 1 move money, insufficient funds → 422, same account → 400, unknown account → 404, nothing changed by rejected transfers");
	}

	record Run(int requested, int ok, Map<Integer, Integer> statuses, String firstError, long elapsedMs, boolean balancesOk,
			long total, long expectedTotal) {
	}

	/**
	 * Each client sends {@code perClient} transfers one after another along its flow (alternating direction when
	 * {@code alternate}); all clients start each round together, like a settle-up burst. Stops sending once {@code budgetMs} is spent or Postgres has
	 * detected 10 deadlocks, so a failing variant reports numbers instead of hitting the sandbox time limit.
	 */
	static Run drive(WalletApplication.Running app, long[][] flows, int perClient, boolean alternate, long budgetMs,
			long[] accountIds, long initial) {
		Database db = app.database();
		int maxId = 0;
		for (long id : accountIds) {
			maxId = (int) Math.max(maxId, id);
		}
		AtomicLongArray expected = new AtomicLongArray(maxId + 1);
		for (long id : accountIds) {
			expected.set((int) id, initial);
		}
		Map<Integer, AtomicInteger> statuses = new ConcurrentHashMap<>();
		AtomicInteger ok = new AtomicInteger();
		String[] firstError = { null };
		CountDownLatch go = new CountDownLatch(1);
		Phaser rounds = new Phaser(flows.length);
		long start = System.nanoTime();
		long deadline = start + budgetMs * 1_000_000;
		try (ExecutorService clients = Executors.newVirtualThreadPerTaskExecutor()) {
			for (int c = 0; c < flows.length; c++) {
				long[] flow = flows[c];
				int client = c;
				clients.submit(() -> {
					go.await();
					try {
						for (int i = 0; i < perClient; i++) {
							if (System.nanoTime() > deadline || db.deadlocksDetected() >= 10) {
								break;
							}
							rounds.arriveAndAwaitAdvance();
							boolean reverse = alternate && i % 2 == 1;
							long from = reverse ? flow[1] : flow[0];
							long to = reverse ? flow[0] : flow[1];
							long amount = 100 + 7L * client + i;
							int status;
							String error;
							try {
								TransferController.HttpResponse r = post(app, from, to, amount);
								status = r.status();
								error = r.error();
							}
							catch (RuntimeException | Error e) {
								status = -1;
								error = e.toString();
							}
							statuses.computeIfAbsent(status, s -> new AtomicInteger()).incrementAndGet();
							if (status == 200) {
								ok.incrementAndGet();
								expected.addAndGet((int) from, -amount);
								expected.addAndGet((int) to, amount);
							}
							else {
								synchronized (firstError) {
									if (firstError[0] == null) {
										firstError[0] = status + " " + error;
									}
								}
							}
						}
					}
					finally {
						rounds.arriveAndDeregister();
					}
					return null;
				});
			}
			go.countDown();
		}
		long elapsedMs = (System.nanoTime() - start) / 1_000_000;
		boolean balancesOk = true;
		long total = 0;
		for (long id : accountIds) {
			Long actual = db.balanceOf(id);
			total += actual == null ? 0 : actual;
			if (actual == null || actual != expected.get((int) id)) {
				balancesOk = false;
			}
		}
		Map<Integer, Integer> counts = new TreeMap<>();
		statuses.forEach((s, n) -> counts.put(s, n.get()));
		return new Run(flows.length * perClient, ok.get(), counts, firstError[0], elapsedMs, balancesOk, total,
				initial * accountIds.length);
	}

	static String failures(Run run) {
		StringBuilder s = new StringBuilder();
		run.statuses().forEach((status, n) -> {
			if (status != 200) {
				s.append(", ").append(n).append(" × ").append(status == -1 ? "exception" : String.valueOf(status));
			}
		});
		return s.toString();
	}

	/** The incident replayed: settle-up style transfers in both directions on the same accounts, all at once. */
	static Outcome oppositeTransfers() throws Exception {
		WalletApplication.Running app = WalletApplication.start();
		Database db = app.database();
		long[] ids = { 1, 2, 3 };
		for (long id : ids) {
			db.createAccount(id, "member-" + id, 1_000_000);
		}
		long[][] flows = { { 1, 2 }, { 2, 1 }, { 2, 3 }, { 3, 2 }, { 3, 1 }, { 1, 3 } };
		Run run = drive(app, flows, 12, false, 4_000, ids, 1_000_000);
		int forced = forcedCycles();
		int deadlocks = db.deadlocksDetected() + forced;
		String stats = run.ok() + "/" + run.requested() + " transfers succeeded" + failures(run) + "; " + deadlocks
				+ " deadlocks detected by Postgres, " + db.lockWaits() + " lock waits, " + db.lockTimeouts()
				+ " lock timeouts, " + run.elapsedMs() + " ms"
				+ (forced > 0 ? " (" + forced + " of them in the forced 2- and 3-way interleavings)" : "");
		if (deadlocks > 0) {
			return new Outcome(false, stats + (deadlocks >= 10 ? " (stopped after 10 deadlocks)" : "")
					+ " (needs 0: each deadlock aborts a transfer, retrying only hides it)");
		}
		if (!run.balancesOk() || run.total() != run.expectedTotal()) {
			return new Outcome(false, stats + "; balances " + balances(db, ids) + " do not match the successful transfers"
					+ " (total " + run.total() + ", expected " + run.expectedTotal() + "): lost update");
		}
		if (db.nonAtomicTransfers() > 0) {
			return new Outcome(false, stats + "; " + db.nonAtomicTransfers()
					+ " transfers debited and credited in different transactions");
		}
		if (run.ok() != run.requested()) {
			return new Outcome(false, stats + (run.firstError() == null ? "" : "; first failure: " + run.firstError()));
		}
		return new Outcome(true, stats + ", total " + run.total() + " conserved");
	}

	/**
	 * The worst interleavings, forced with the database's chaos hook instead of hoping traffic hits them: rounds of
	 * 1→2 with 2→1, then 1→2, 2→3 and 3→1 (and the reverse triangle), each transaction held after its first row lock
	 * until all got one. A lock order that depends on the direction (or only on the pair) deadlocks here every time.
	 */
	static int forcedCycles() throws Exception {
		WalletApplication.Running app = WalletApplication.start();
		Database db = app.database();
		for (long id = 1; id <= 3; id++) {
			db.createAccount(id, "member-" + id, 1_000_000);
		}
		long[][][] rounds = { { { 1, 2 }, { 2, 1 } }, { { 1, 2 }, { 2, 3 }, { 3, 1 } }, { { 2, 1 }, { 3, 2 }, { 1, 3 } } };
		for (int repeat = 0; repeat < 2; repeat++) {
			for (long[][] round : rounds) {
				db.interleaveFirstLocks(round.length);
				CountDownLatch go = new CountDownLatch(1);
				try (ExecutorService clients = Executors.newVirtualThreadPerTaskExecutor()) {
					for (long[] t : round) {
						clients.submit(() -> {
							go.await();
							return post(app, t[0], t[1], 100);
						});
					}
					go.countDown();
				}
			}
		}
		db.interleaveFirstLocks(0);
		return db.deadlocksDetected();
	}

	/** Transfers on disjoint account pairs share no row: they must not wait for each other. */
	static Outcome parallelism() {
		WalletApplication.Running app = WalletApplication.start();
		Database db = app.database();
		int pairs = 12;
		long[] ids = new long[pairs * 2];
		long[][] flows = new long[pairs][];
		for (int p = 0; p < pairs; p++) {
			ids[2 * p] = 101 + 2 * p;
			ids[2 * p + 1] = 102 + 2 * p;
			flows[p] = new long[] { ids[2 * p], ids[2 * p + 1] };
		}
		for (long id : ids) {
			db.createAccount(id, "member-" + id, 1_000_000);
		}
		Run run = drive(app, flows, 8, true, 4_000, ids, 1_000_000);
		int overlap = db.maxConcurrentLockHolders();
		String stats = run.ok() + "/" + run.requested() + " transfers on " + pairs + " disjoint pairs succeeded"
				+ failures(run) + " in " + run.elapsedMs() + " ms; at most " + overlap
				+ " transaction(s) held row locks at the same time";
		if (run.ok() != run.requested() || !run.balancesOk() || db.deadlocksDetected() > 0) {
			return new Outcome(false, stats + ", " + db.deadlocksDetected() + " deadlocks"
					+ (run.balancesOk() ? "" : ", balances do not match the successful transfers"));
		}
		if (overlap < 4) {
			return new Outcome(false, stats + " (needs ≥ 4: unrelated transfers are serialized)");
		}
		return new Outcome(true, stats);
	}

}
