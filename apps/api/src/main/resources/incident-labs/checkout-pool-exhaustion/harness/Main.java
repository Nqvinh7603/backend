import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.io.PrintStream;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * Hidden verification harness of checkout-pool-exhaustion. One check per JVM: stdin is "<check>\n<nonce>\n".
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
				case "load" -> load();
				case "pool-hold" -> poolHold();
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

	/** The payment provider: slow when told so, declines customers whose id starts with "declined". */
	static final class StubProvider implements PaymentClient {

		final long latencyMs;

		final AtomicInteger charges = new AtomicInteger();

		final AtomicInteger chargedInsideTransaction = new AtomicInteger();

		final Map<String, Integer> chargesPerOrder = new ConcurrentHashMap<>();

		StubProvider(long latencyMs) {
			this.latencyMs = latencyMs;
		}

		@Override
		public PaymentClient.PaymentResult charge(String orderId, String customerId, long amountCents) {
			try {
				TransactionTemplate.currentConnection();
				chargedInsideTransaction.incrementAndGet();
			}
			catch (IllegalStateException outsideTransaction) {
				// expected after the fix
			}
			charges.incrementAndGet();
			chargesPerOrder.merge(orderId, 1, Integer::sum);
			try {
				Thread.sleep(latencyMs);
			}
			catch (InterruptedException e) {
				Thread.currentThread().interrupt();
			}
			return customerId.startsWith("declined") ? PaymentClient.PaymentResult.declined("card_declined")
					: PaymentClient.PaymentResult.approved("ch_" + orderId);
		}

	}

	static Outcome functional() {
		StubProvider provider = new StubProvider(40);
		CheckoutApplication.Running app = CheckoutApplication.start(provider);
		app.database().seedStock("SKU-MUG", 5);

		CheckoutController.HttpResponse ok = app.controller()
			.post(new CheckoutController.CheckoutRequest("cust-1", "SKU-MUG", 2, 1200));
		if (ok.status() != 200 || ok.order() == null || ok.order().status() != OrderRepository.Status.PAID) {
			return new Outcome(false, "approved card: expected 200 PAID, got " + describe(ok));
		}
		var row = app.database().ordersSnapshot().get(ok.order().id());
		if (row == null || !"PAID".equals(row.status) || row.paymentReference == null || row.amountCents != 2400) {
			return new Outcome(false, "approved card: the orders row is not PAID with a payment reference and 2400 cents");
		}
		if (app.database().stockOf("SKU-MUG") != 3) {
			return new Outcome(false, "approved card: stock should be 3, is " + app.database().stockOf("SKU-MUG"));
		}

		CheckoutController.HttpResponse declined = app.controller()
			.post(new CheckoutController.CheckoutRequest("declined-7", "SKU-MUG", 1, 1200));
		if (declined.status() != 402 || declined.order() == null
				|| declined.order().status() != OrderRepository.Status.PAYMENT_FAILED) {
			return new Outcome(false, "declined card: expected 402 PAYMENT_FAILED, got " + describe(declined));
		}
		if (!"PAYMENT_FAILED".equals(app.database().ordersSnapshot().get(declined.order().id()).status)) {
			return new Outcome(false, "declined card: the orders row is not PAYMENT_FAILED");
		}
		if (app.database().stockOf("SKU-MUG") != 3) {
			return new Outcome(false, "declined card: the reserved unit must go back on the shelf (stock 3), stock is "
					+ app.database().stockOf("SKU-MUG"));
		}

		int ordersBefore = app.database().ordersSnapshot().size();
		CheckoutController.HttpResponse outOfStock = app.controller()
			.post(new CheckoutController.CheckoutRequest("cust-2", "SKU-MUG", 10, 1200));
		if (outOfStock.status() != 409) {
			return new Outcome(false, "out of stock: expected 409, got " + describe(outOfStock));
		}
		if (provider.charges.get() != 2 || app.database().ordersSnapshot().size() != ordersBefore) {
			return new Outcome(false, "out of stock: nobody may be charged and no order created (charges="
					+ provider.charges.get() + ")");
		}
		if (app.pool().active() != 0) {
			return new Outcome(false, "connection leak: " + app.pool().active() + " connection(s) still borrowed");
		}
		return new Outcome(true, "approved → 200 PAID, declined → 402 PAYMENT_FAILED with stock released, out of stock → 409 without a charge, no leaked connection");
	}

	/** The incident replayed: the provider answers in 600 ms and 60 checkouts arrive together. */
	static Outcome load() throws Exception {
		int requests = 60;
		StubProvider provider = new StubProvider(600);
		CheckoutApplication.Running app = CheckoutApplication.start(provider);
		app.database().seedStock("SKU-HOODIE", 1000);
		CountDownLatch go = new CountDownLatch(1);
		List<Future<long[]>> futures = new ArrayList<>();
		try (ExecutorService clients = Executors.newVirtualThreadPerTaskExecutor()) {
			for (int i = 0; i < requests; i++) {
				String customer = "cust-" + i;
				futures.add(clients.submit(() -> {
					go.await();
					long start = System.nanoTime();
					CheckoutController.HttpResponse response = app.controller()
						.post(new CheckoutController.CheckoutRequest(customer, "SKU-HOODIE", 1, 4900));
					return new long[] { response.status(), (System.nanoTime() - start) / 1_000_000 };
				}));
			}
			go.countDown();
		}
		int ok = 0;
		int unavailable = 0;
		List<Long> latencies = new ArrayList<>();
		for (Future<long[]> f : futures) {
			long[] r = f.get();
			if (r[0] == 200) {
				ok++;
			}
			else if (r[0] == 503) {
				unavailable++;
			}
			latencies.add(r[1]);
		}
		latencies.sort(Long::compare);
		long p99 = latencies.get((int) Math.ceil(latencies.size() * 0.99) - 1);
		long paid = app.database().ordersSnapshot().values().stream().filter(o -> "PAID".equals(o.status)).count();
		String stats = ok + "/" + requests + " succeeded, " + unavailable + " × 503 (pool timeouts: "
				+ app.pool().timeouts() + "), p99 " + p99 + " ms, max connection hold " + app.pool().maxHoldMs() + " ms";
		if (ok != requests || paid != requests || app.database().stockOf("SKU-HOODIE") != 1000 - requests) {
			return new Outcome(false, stats);
		}
		if (p99 > 1500) {
			return new Outcome(false, stats + " (budget: p99 ≤ 1500 ms with the provider at 600 ms)");
		}
		return new Outcome(true, stats);
	}

	/** Root cause, measured directly: is a connection held while the provider is called? */
	static Outcome poolHold() throws Exception {
		StubProvider provider = new StubProvider(600);
		CheckoutApplication.Running app = CheckoutApplication.start(provider);
		app.database().seedStock("SKU-CAP", 100);
		try (ExecutorService clients = Executors.newVirtualThreadPerTaskExecutor()) {
			for (int i = 0; i < 8; i++) {
				String customer = (i % 4 == 0 ? "declined-" : "cust-") + i;
				clients.submit(() -> app.controller().post(new CheckoutController.CheckoutRequest(customer, "SKU-CAP", 1, 900)));
			}
		}
		int charges = provider.charges.get();
		int inside = provider.chargedInsideTransaction.get();
		long maxHold = app.pool().maxHoldMs();
		String stats = "max connection hold " + maxHold + " ms with a 600 ms provider; " + inside + "/" + charges
				+ " charges made inside a transaction";
		if (charges != 8) {
			return new Outcome(false, "expected 8 charges by the time the requests returned, got " + charges);
		}
		if (inside > 0 || maxHold >= 300) {
			return new Outcome(false, stats);
		}
		return new Outcome(true, stats);
	}

	static String describe(CheckoutController.HttpResponse r) {
		return r.status() + (r.order() == null ? "" : " " + r.order().status()) + (r.error() == null ? "" : " " + r.error());
	}

}
