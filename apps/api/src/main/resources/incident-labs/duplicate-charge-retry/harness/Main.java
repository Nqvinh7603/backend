import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.io.PrintStream;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Hidden verification harness of duplicate-charge-retry. One check per JVM: stdin is "<check>\n<nonce>\n".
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
				case "flaky-network" -> flakyNetwork();
				case "client-retry" -> clientRetry();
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

	/** What happens to the n-th request the acquirer receives for an order (requests past the schedule: OK). */
	enum Fault {

		/** Processed normally, response delivered. */
		OK,
		/** Processed (a new key captures the money) but the response is lost: the client reads a timeout. */
		CHARGED_THEN_TIMEOUT,
		/** Lost on the way in: nothing charged, the client reads a timeout. */
		LOST,
		/** 503 before anything is charged. */
		SERVER_ERROR

	}

	/**
	 * The acquirer as its API docs describe it: Idempotency-Key required, same key + same parameters within 24 h
	 * replays the stored charge without moving money, same key + other parameters is 422, a new key is a new charge.
	 * Cards "tok_declined" are declined with 402. Faults follow a fixed schedule per order, so runs are deterministic.
	 */
	static final class SimulatedAcquirer implements AcquirerClient {

		record Stored(String fingerprint, AcquirerClient.Charge charge, AcquirerClientException error) {
		}

		final Map<String, OrderRepository.Order> known = new HashMap<>();

		final Map<String, List<Fault>> schedule = new HashMap<>();

		final Map<String, Integer> requestsPerOrder = new HashMap<>();

		final Map<String, Stored> byKey = new HashMap<>();

		final Map<String, List<AcquirerClient.Charge>> capturesPerOrder = new HashMap<>();

		int requests;

		int replays;

		int sequence = 3_000_000;

		synchronized void expect(OrderRepository.Order order, List<Fault> faults) {
			known.put(order.id(), order);
			schedule.put(order.id(), faults);
		}

		@Override
		public AcquirerClient.Charge charge(AcquirerClient.ChargeRequest request) {
			Fault fault;
			AcquirerClient.Charge result;
			synchronized (this) {
				requests++;
				if (request == null || request.reference() == null || !known.containsKey(request.reference())) {
					throw new AcquirerClientException(400, "invalid_reference");
				}
				OrderRepository.Order order = known.get(request.reference());
				int n = requestsPerOrder.merge(order.id(), 1, Integer::sum);
				List<Fault> faults = schedule.get(order.id());
				fault = n <= faults.size() ? faults.get(n - 1) : Fault.OK;
				if (fault == Fault.LOST) {
					throw timeout();
				}
				if (fault == Fault.SERVER_ERROR) {
					throw new AcquirerServerException(503, "Service Unavailable");
				}
				String key = request.idempotencyKey();
				if (key == null || key.isBlank()) {
					throw new AcquirerClientException(400, "idempotency_key_required");
				}
				if (request.amount() != order.amount() || !order.currency().equals(request.currency())
						|| !order.cardToken().equals(request.cardToken())) {
					throw new AcquirerClientException(400, "amount_or_card_mismatch");
				}
				String fingerprint = request.reference() + "|" + request.cardToken() + "|" + request.amount() + "|"
						+ request.currency();
				Stored stored = byKey.get(key);
				if (stored != null) {
					if (!stored.fingerprint().equals(fingerprint)) {
						throw new AcquirerClientException(422, "idempotency_key_in_use");
					}
					replays++;
				}
				else if ("tok_declined".equals(request.cardToken())) {
					stored = new Stored(fingerprint, null, new AcquirerClientException(402, "card_declined"));
					byKey.put(key, stored);
				}
				else {
					AcquirerClient.Charge charge = new AcquirerClient.Charge("ch_" + (++sequence), order.id(),
							request.amount(), request.currency());
					capturesPerOrder.computeIfAbsent(order.id(), id -> new ArrayList<>()).add(charge);
					stored = new Stored(fingerprint, charge, null);
					byKey.put(key, stored);
				}
				if (stored.error() != null) {
					throw new AcquirerClientException(stored.error().status(), stored.error().code());
				}
				result = stored.charge();
			}
			if (fault == Fault.CHARGED_THEN_TIMEOUT) {
				throw timeout();
			}
			return result;
		}

		static AcquirerTimeoutException timeout() {
			return new AcquirerTimeoutException(
					"I/O error on POST request for \"https://api.acquirer.example/v1/charges\": Read timed out");
		}

		synchronized int requestsFor(String orderId) {
			return requestsPerOrder.getOrDefault(orderId, 0);
		}

		synchronized List<AcquirerClient.Charge> capturesOf(String orderId) {
			return List.copyOf(capturesPerOrder.getOrDefault(orderId, List.of()));
		}

	}

	record Case(OrderRepository.Order order, List<Fault> faults) {
	}

	static Outcome functional() {
		SimulatedAcquirer acquirer = new SimulatedAcquirer();
		PaymentApplication.Running app = PaymentApplication.start(acquirer);

		OrderRepository.Order happy = app.orders().create("cus_1", "tok_visa", 1_249_000, "VND");
		acquirer.expect(happy, List.of());
		PaymentController.HttpResponse r = app.controller().post(happy.id());
		if (r.status() != 200 || app.orders().find(happy.id()).status() != OrderRepository.Status.PAID) {
			return new Outcome(false, "approved card: expected 200 PAID, got " + describe(r));
		}
		List<AcquirerClient.Charge> captures = acquirer.capturesOf(happy.id());
		if (captures.size() != 1 || !captures.get(0).id().equals(app.orders().find(happy.id()).chargeId())) {
			return new Outcome(false, "approved card: expected one capture recorded as the order's chargeId, captures="
					+ captures.size());
		}

		OrderRepository.Order declined = app.orders().create("cus_2", "tok_declined", 350_000, "VND");
		acquirer.expect(declined, List.of());
		r = app.controller().post(declined.id());
		OrderRepository.Order row = app.orders().find(declined.id());
		if (r.status() != 402 || row.status() != OrderRepository.Status.PAYMENT_FAILED
				|| !"card_declined".equals(row.failureCode())) {
			return new Outcome(false, "declined card: expected 402 PAYMENT_FAILED card_declined, got " + describe(r));
		}
		if (acquirer.requestsFor(declined.id()) != 1) {
			return new Outcome(false, "declined card: a 402 is final, expected 1 request to the acquirer, got "
					+ acquirer.requestsFor(declined.id()));
		}

		OrderRepository.Order flaky5xx = app.orders().create("cus_3", "tok_visa", 890_000, "VND");
		acquirer.expect(flaky5xx, List.of(Fault.SERVER_ERROR));
		r = app.controller().post(flaky5xx.id());
		if (r.status() != 200 || acquirer.capturesOf(flaky5xx.id()).size() != 1
				|| acquirer.requestsFor(flaky5xx.id()) != 2) {
			return new Outcome(false, "503 then success: expected 200 PAID after 2 requests with 1 capture, got "
					+ describe(r) + ", requests=" + acquirer.requestsFor(flaky5xx.id()) + ", captures="
					+ acquirer.capturesOf(flaky5xx.id()).size());
		}

		OrderRepository.Order lost = app.orders().create("cus_4", "tok_visa", 2_150_000, "VND");
		acquirer.expect(lost, List.of(Fault.LOST));
		r = app.controller().post(lost.id());
		if (r.status() != 200 || acquirer.capturesOf(lost.id()).size() != 1) {
			return new Outcome(false, "request lost before reaching the acquirer: expected a retry and 200 PAID, got "
					+ describe(r) + ", captures=" + acquirer.capturesOf(lost.id()).size());
		}

		int before = acquirer.requestsFor(happy.id());
		r = app.controller().post(happy.id());
		if (r.status() != 200 || acquirer.requestsFor(happy.id()) != before) {
			return new Outcome(false, "paying an already PAID order again must not call the acquirer, got "
					+ describe(r));
		}
		if (app.controller().post("ord_404").status() != 404) {
			return new Outcome(false, "unknown order: expected 404");
		}
		return new Outcome(true, "approved → 200 PAID (1 capture), declined → 402 after 1 request, 503 and lost request "
				+ "→ retried to PAID with 1 capture, paid order resubmitted → no new request");
	}

	/** The incident replayed: 400 orders through a flaky acquirer, every order called once like during the incident. */
	static Outcome flakyNetwork() throws Exception {
		SimulatedAcquirer acquirer = new SimulatedAcquirer();
		PaymentApplication.Running app = PaymentApplication.start(acquirer);
		Random random = new Random(20261202);
		List<Case> cases = new ArrayList<>();
		for (int i = 0; i < 400; i++) {
			int roll = random.nextInt(100);
			boolean decline = roll < 2;
			List<Fault> faults = roll < 2 ? List.of()
					: roll < 12 ? List.of(Fault.CHARGED_THEN_TIMEOUT)
					: roll < 15 ? List.of(Fault.CHARGED_THEN_TIMEOUT, Fault.CHARGED_THEN_TIMEOUT)
					: roll < 19 ? List.of(Fault.LOST)
					: roll < 23 ? List.of(Fault.SERVER_ERROR)
					: roll < 26 ? List.of(Fault.LOST, Fault.CHARGED_THEN_TIMEOUT)
					: List.of();
			long amount = (150 + random.nextInt(4850)) * 1000L;
			OrderRepository.Order order = app.orders().create("cus_" + i, decline ? "tok_declined" : "tok_visa", amount,
					"VND");
			acquirer.expect(order, faults);
			cases.add(new Case(order, faults));
		}
		try (ExecutorService clients = Executors.newVirtualThreadPerTaskExecutor()) {
			for (Case c : cases) {
				clients.submit(() -> app.controller().post(c.order().id()));
			}
		}
		return ledger(app, acquirer, cases, "400 orders, 1 call each");
	}

	/**
	 * order-service's own retry: a 502/504 is an unknown outcome, so it calls POST /api/payments again with the same
	 * order (1 s later in production, 100 ms here). Orders whose 3 attempts all time out, orders lost 3 times, orders
	 * hit by 503 3 times, and paid orders resubmitted by the app.
	 */
	static Outcome clientRetry() throws Exception {
		SimulatedAcquirer acquirer = new SimulatedAcquirer();
		PaymentApplication.Running app = PaymentApplication.start(acquirer);
		List<Case> cases = new ArrayList<>();
		List<List<Fault>> groups = List.of(
				List.of(Fault.CHARGED_THEN_TIMEOUT, Fault.CHARGED_THEN_TIMEOUT, Fault.CHARGED_THEN_TIMEOUT),
				List.of(Fault.LOST, Fault.LOST, Fault.LOST),
				List.of(Fault.SERVER_ERROR, Fault.SERVER_ERROR, Fault.SERVER_ERROR), List.of());
		for (int i = 0; i < 120; i++) {
			OrderRepository.Order order = app.orders().create("cus_" + i, "tok_visa", (300 + 7 * i) * 1000L, "VND");
			List<Fault> faults = groups.get(i % groups.size());
			acquirer.expect(order, faults);
			cases.add(new Case(order, faults));
		}
		try (ExecutorService clients = Executors.newVirtualThreadPerTaskExecutor()) {
			for (Case c : cases) {
				clients.submit(() -> {
					int status = app.controller().post(c.order().id()).status();
					if (status == 502 || status == 504) {
						Thread.sleep(100);
						app.controller().post(c.order().id());
					}
					else if (c.faults().isEmpty()) {
						app.controller().post(c.order().id());
					}
					return null;
				});
			}
		}
		return ledger(app, acquirer, cases, "120 orders, order-service retries 502/504 once");
	}

	/** Money check: every payable order PAID with exactly one capture, recorded as its chargeId; declines untouched. */
	static Outcome ledger(PaymentApplication.Running app, SimulatedAcquirer acquirer, List<Case> cases, String what) {
		int twice = 0;
		int more = 0;
		int notPaid = 0;
		int paidWithoutMatchingCharge = 0;
		int badDeclines = 0;
		long owed = 0;
		long captured = 0;
		String example = "";
		for (Case c : cases) {
			OrderRepository.Order row = app.orders().find(c.order().id());
			List<AcquirerClient.Charge> captures = acquirer.capturesOf(c.order().id());
			for (AcquirerClient.Charge charge : captures) {
				captured += charge.amount();
			}
			if ("tok_declined".equals(c.order().cardToken())) {
				if (row.status() != OrderRepository.Status.PAYMENT_FAILED || !captures.isEmpty()
						|| acquirer.requestsFor(c.order().id()) != 1) {
					badDeclines++;
				}
				continue;
			}
			owed += c.order().amount();
			if (captures.size() == 2) {
				twice++;
			}
			else if (captures.size() > 2) {
				more++;
			}
			if (example.isEmpty() && captures.size() > 1) {
				example = "; e.g. " + row.id() + " " + c.faults() + " → " + captures.size() + " captures";
			}
			if (row.status() != OrderRepository.Status.PAID) {
				notPaid++;
				if (example.isEmpty()) {
					example = "; e.g. " + row.id() + " " + c.faults() + " → " + row.status() + " with "
							+ captures.size() + " capture(s)";
				}
			}
			else if (captures.isEmpty() || captures.size() == 1 && !captures.get(0).id().equals(row.chargeId())) {
				paidWithoutMatchingCharge++;
			}
		}
		String stats = what + ": " + twice + " charged twice, " + more + " charged 3+ times, " + notPaid
				+ " not PAID; captured " + String.format("%,d", captured) + " VND vs owed " + String.format("%,d", owed)
				+ " VND; " + acquirer.requests + " acquirer requests, " + acquirer.replays + " idempotent replays";
		if (paidWithoutMatchingCharge > 0) {
			stats += "; " + paidWithoutMatchingCharge + " PAID orders whose chargeId is not their single capture";
		}
		if (badDeclines > 0) {
			stats += "; " + badDeclines + " declined orders not PAYMENT_FAILED after exactly 1 request";
		}
		boolean pass = twice == 0 && more == 0 && notPaid == 0 && paidWithoutMatchingCharge == 0 && badDeclines == 0
				&& captured == owed;
		return new Outcome(pass, stats + (pass ? "" : example));
	}

	static String describe(PaymentController.HttpResponse r) {
		return r.status() + (r.order() == null ? "" : " " + r.order().status()) + (r.error() == null ? "" : " " + r.error());
	}

}
