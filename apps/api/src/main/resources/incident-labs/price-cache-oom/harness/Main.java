import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.io.PrintStream;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.HexFormat;
import java.util.Locale;
import java.util.SplittableRandom;

/**
 * Hidden verification harness of price-cache-oom. One check per JVM: stdin is "<check>\n<nonce>\n".
 * Prints exactly one line "@@CHECK <check> PASS|FAIL <token> <detail>" (token = sha256(nonce:check:STATUS), see
 * VerifyGrader). The nonce is read before any lab class is touched and lives only in main's locals.
 * The heap (-Xmx) is fixed by the sandbox (lab.json memoryMb), the TTL by PricingApplication (read-only).
 */
public class Main {

	record Outcome(boolean pass, String detail) {
	}

	static final Instant T0 = Instant.parse("2026-12-03T05:00:00Z");

	static final long MB = 1024 * 1024;

	/** Heap the service may keep (cache included) after a full GC, over the soak replay. */
	static final long SOAK_BUDGET_MB = 40;

	/** Remote price-engine calls allowed, as a share of requests, on the hot-key replay. */
	static final double ENGINE_CALL_BUDGET = 0.20;

	public static void main(String[] args) throws Exception {
		BufferedReader stdin = new BufferedReader(new InputStreamReader(System.in, StandardCharsets.UTF_8));
		String check = String.valueOf(stdin.readLine()).strip();
		String nonce = String.valueOf(stdin.readLine()).strip();
		PrintStream out = System.out;
		Outcome outcome;
		try {
			outcome = switch (check) {
				case "functional" -> functional();
				case "soak" -> soak();
				case "hit-rate" -> hitRate();
				default -> new Outcome(false, "unknown check " + check);
			};
		}
		catch (OutOfMemoryError oom) {
			outcome = new Outcome(false, "OutOfMemoryError: Java heap space (-Xmx" + Runtime.getRuntime().maxMemory() / MB + "m)");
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

	/** Wall clock under the harness' control (the TTL is 60 s; the replays cover minutes in milliseconds). */
	static final class LabClock extends Clock {

		private volatile Instant now;

		LabClock(Instant start) {
			this.now = start;
		}

		void advance(Duration d) {
			now = now.plus(d);
		}

		@Override
		public ZoneId getZone() {
			return ZoneOffset.UTC;
		}

		@Override
		public Clock withZone(ZoneId zone) {
			return this;
		}

		@Override
		public Instant instant() {
			return now;
		}

	}

	static Outcome functional() {
		long seed = new SecureRandom().nextLong();
		LabClock clock = new LabClock(T0);
		PriceEngineClient engine = new PriceEngineClient(seed);
		PriceEngineClient reference = new PriceEngineClient(seed);
		CustomerDirectory customers = new CustomerDirectory();
		customers.assign("cust-gold-1", Segment.GOLD);
		customers.assign("cust-gold-2", Segment.GOLD);
		customers.assign("cust-std-1", Segment.STANDARD);
		customers.assign("cust-staff-1", Segment.STAFF);
		PricingApplication.Running app = PricingApplication.start(engine, customers, clock);
		String[] who = { "cust-gold-1", "cust-std-1", "cust-gold-2", "cust-staff-1", null };
		String[][] items = { { "SKU-10042", "VND" }, { "SKU-10042", "USD" }, { "SKU-20777", "SGD" } };

		for (int round = 0; round < 2; round++) {
			for (String[] item : items) {
				for (String customer : who) {
					String error = expect(app, reference, customers, item[0], item[1], customer, "");
					if (error != null) {
						return new Outcome(false, error);
					}
				}
			}
			clock.advance(Duration.ofSeconds(5));
		}
		long gold = app.controller().get("SKU-10042", "VND", "cust-gold-1").body().finalPriceMinor();
		long standard = app.controller().get("SKU-10042", "VND", "cust-std-1").body().finalPriceMinor();
		if (gold >= standard) {
			return new Outcome(false, "GOLD must pay less than STANDARD for SKU-10042 VND: " + gold + " vs " + standard);
		}

		// Merchandising changes the list price; customers must see it once the 60 s TTL has passed.
		long oldList = reference.quote("SKU-10042", "VND", Segment.STANDARD).listPriceMinor();
		long newList = oldList + 1_234_000;
		engine.publishListPrice("SKU-10042", "VND", newList);
		reference.publishListPrice("SKU-10042", "VND", newList);
		clock.advance(Duration.ofSeconds(61));
		for (String customer : who) {
			String error = expect(app, reference, customers, "SKU-10042", "VND", customer,
					" 61 s after a list price change (TTL 60 s)");
			if (error != null) {
				return new Outcome(false, error);
			}
		}
		if (app.controller().get("SKU-10042", "EUR", "cust-std-1").status() != 400) {
			return new Outcome(false, "unsupported currency EUR must still answer 400");
		}
		return new Outcome(true, "prices right for 4 segments × 3 currencies (and anonymous), GOLD < STANDARD, list price change visible after the 60 s TTL");
	}

	static String expect(PricingApplication.Running app, PriceEngineClient reference, CustomerDirectory customers,
			String sku, String currency, String customer, String when) {
		Segment segment = customers.segmentOf(customer);
		PriceController.HttpResponse response = app.controller().get(sku, currency, customer);
		if (response.status() != 200 || response.body() == null) {
			return sku + " " + currency + " for " + customer + when + ": expected 200, got " + response.status() + " "
					+ response.error();
		}
		PriceQuote got = response.body();
		PriceQuote want = reference.quote(sku, currency, segment);
		if (!sku.equals(got.sku()) || !currency.equals(got.currency()) || got.segment() != segment
				|| got.finalPriceMinor() != want.finalPriceMinor() || got.listPriceMinor() != want.listPriceMinor()) {
			return sku + " " + currency + " for " + customer + " (" + segment + ")" + when + ": expected "
					+ want.finalPriceMinor() + " (" + segment + "), got " + got.finalPriceMinor() + " (" + got.segment()
					+ ", " + got.sku() + " " + got.currency() + ")";
		}
		return null;
	}

	static long usedAfterGc() {
		Runtime rt = Runtime.getRuntime();
		System.gc();
		System.gc();
		return rt.totalMemory() - rt.freeMemory();
	}

	/**
	 * The incident replayed: 150 000 quotes, uniformly spread over 20 000 SKUs × 3 currencies, from 50 000 customers,
	 * 1 000 requests per simulated second. Heap retained after a full GC is sampled every 10 000 requests.
	 */
	static Outcome soak() {
		int requests = 150_000;
		long seed = new SecureRandom().nextLong();
		LabClock clock = new LabClock(T0);
		PriceEngineClient engine = new PriceEngineClient(seed);
		PricingApplication.Running app = PricingApplication.start(engine, new CustomerDirectory(), clock);
		String[] currencies = { "VND", "USD", "SGD" };
		SplittableRandom random = new SplittableRandom(20261203);
		long baseline = usedAfterGc();
		long maxRetained = 0;
		int done = 0;
		try {
			for (int i = 1; i <= requests; i++) {
				String sku = "SKU-" + (100_000 + random.nextInt(20_000));
				String currency = currencies[random.nextInt(3)];
				PriceController.HttpResponse response = app.controller().get(sku, currency, "cust-" + random.nextInt(50_000));
				if (response.status() != 200) {
					return new Outcome(false, "request " + i + ": " + response.status() + " " + response.error());
				}
				response = null;
				done = i;
				if (i % 1000 == 0) {
					clock.advance(Duration.ofSeconds(1));
				}
				if (i % 10_000 == 0) {
					long retained = Math.max(0, usedAfterGc() - baseline);
					maxRetained = Math.max(maxRetained, retained);
					if (retained > SOAK_BUDGET_MB * MB) {
						return new Outcome(false, "after " + i + " quotes the service keeps " + mb(retained)
								+ " MB of heap after a full GC (budget " + SOAK_BUDGET_MB + " MB) and it keeps growing");
					}
				}
			}
		}
		catch (OutOfMemoryError oom) {
			app = null;
			engine = null;
			return new Outcome(false, "OutOfMemoryError: Java heap space after " + done + " quotes (-Xmx"
					+ Runtime.getRuntime().maxMemory() / MB + "m)");
		}
		return new Outcome(true, requests + " quotes from 50000 customers over 20000 SKUs × 3 currencies: max heap kept after GC "
				+ mb(maxRetained) + " MB (budget " + SOAK_BUDGET_MB + " MB), " + engine.calls() + " engine calls");
	}

	/**
	 * Normal traffic: 60 000 requests over 2 simulated minutes (the TTL expires twice), 20 000 customers, product
	 * popularity Zipf-like (s = 1.4) over 5 000 SKUs, 70% VND, a GC every 2 simulated seconds. Counts the remote
	 * price-engine calls.
	 */
	static Outcome hitRate() {
		int requests = 60_000;
		int skus = 5_000;
		long seed = new SecureRandom().nextLong();
		LabClock clock = new LabClock(T0);
		PriceEngineClient engine = new PriceEngineClient(seed);
		PricingApplication.Running app = PricingApplication.start(engine, new CustomerDirectory(), clock);
		double[] cdf = new double[skus];
		double sum = 0;
		for (int i = 0; i < skus; i++) {
			sum += Math.pow(i + 1, -1.4);
			cdf[i] = sum;
		}
		SplittableRandom random = new SplittableRandom(4457);
		for (int i = 1; i <= requests; i++) {
			int rank = java.util.Arrays.binarySearch(cdf, random.nextDouble() * sum);
			int product = rank >= 0 ? rank : Math.min(skus - 1, -rank - 1);
			int c = random.nextInt(100);
			String currency = c < 70 ? "VND" : c < 90 ? "USD" : "SGD";
			PriceController.HttpResponse response = app.controller()
				.get("SKU-" + (200_000 + product), currency, "cust-" + random.nextInt(20_000));
			if (response.status() != 200) {
				return new Outcome(false, "request " + i + ": " + response.status() + " " + response.error());
			}
			if (i % 1000 == 0) {
				clock.advance(Duration.ofSeconds(2));
				// Production runs a young GC every ~2 s at this rate; a cache must survive GCs, not depend on their timing.
				System.gc();
			}
		}
		long calls = engine.calls();
		double share = (double) calls / requests;
		String stats = calls + " price-engine calls for " + requests + " requests (" + pct(share) + "%, budget ≤ "
				+ pct(ENGINE_CALL_BUDGET) + "%)";
		return new Outcome(share <= ENGINE_CALL_BUDGET, stats);
	}

	static String mb(long bytes) {
		return String.format(Locale.ROOT, "%.1f", (double) bytes / MB);
	}

	static String pct(double share) {
		return String.format(Locale.ROOT, "%.1f", share * 100);
	}

}
