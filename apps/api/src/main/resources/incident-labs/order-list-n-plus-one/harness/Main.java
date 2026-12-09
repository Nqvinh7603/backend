import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.io.PrintStream;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

/**
 * Hidden verification harness of order-list-n-plus-one. One check per JVM: stdin is "<check>\n<nonce>\n".
 * Prints exactly one line "@@CHECK <check> PASS|FAIL <token> <detail>" (token = sha256(nonce:check:STATUS), see
 * VerifyGrader). The nonce is read before any lab class is touched and lives only in main's locals.
 * Every check seeds a fresh Database and starts a fresh application, so nothing can be warmed up in advance; the
 * statement and row counters include everything the application does from start-up on.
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
				case "query-count" -> queryCount();
				case "page-200" -> page200();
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

	// ---- fixture: deterministic data, and the harness' own copy of what every row must look like ----

	record Expected(long id, Instant createdAt, String status, String customerName, int itemCount, long totalCents) {
	}

	static final class Fixture {

		final Database database = new Database();

		final List<Expected> newestFirst = new ArrayList<>();

	}

	static final String[] FIRST = { "An", "Bao", "Chi", "Dung", "Giang", "Ha", "Hieu", "Hoa", "Khanh", "Lan", "Linh",
			"Long", "Mai", "Minh", "Nam", "Ngoc", "Phuong", "Quang", "Thao", "Vy" };

	static final String[] MIDDLE = { "Anh", "Bich", "Duc", "Gia", "Hai", "Hong", "Huu", "Kim", "Manh", "My", "Ngoc",
			"Nhat", "Phuc", "Quoc", "Thanh", "Thi", "Thu", "Tuan", "Van", "Xuan" };

	static final String[] LAST = { "Bui", "Cao", "Dang", "Dinh", "Do", "Duong", "Ho", "Hoang", "Huynh", "Lam", "Le",
			"Ly", "Mai", "Ngo", "Nguyen", "Pham", "Phan", "Tran", "Truong", "Vu" };

	static final String[] STATUS = { "PAID", "SHIPPED", "DELIVERED", "PAID", "REFUNDED" };

	/** Unique name for ids 1..8000. */
	static String nameOf(long id) {
		int n = (int) (id - 1);
		return LAST[(n / 400) % 20] + " " + MIDDLE[(n / 20) % 20] + " " + FIRST[n % 20];
	}

	static Fixture seed(int customers, int orders) {
		Fixture f = new Fixture();
		for (long c = 1; c <= customers; c++) {
			f.database.insertCustomer(c, nameOf(c), "customer" + c + "@mail.example", c % 7 == 0 ? "B2B" : null);
		}
		Instant t0 = Instant.parse("2026-01-05T00:00:00Z");
		long itemId = 9_000_000;
		Instant previous = t0;
		for (int i = 0; i < orders; i++) {
			long id = 500_000 + i;
			long customerId = (i * 7919L) % customers + 1; // 200 consecutive orders → 200 different customers
			Instant createdAt = t0.plusSeconds(i * 60L);
			if (i % 9 == 4) {
				createdAt = previous; // same second as the previous order: the tie is broken by id desc
			}
			if (i % 50 == 25) {
				createdAt = t0.plusSeconds((i - 40) * 60L + 30); // imported late: newer id, older timestamp
			}
			previous = createdAt;
			int lines = i % 17 == 3 ? 0 : 1 + (i * 31 % 5);
			long total = 0;
			for (int j = 0; j < lines; j++) {
				int qty = 1 + (i + j) % 3;
				long unit = 1000 + ((i * 13L + j * 7L) % 90) * 100;
				f.database.insertItem(itemId++, id, "SKU-" + (1000 + (i * 7 + j * 11) % 400), qty, unit);
				total += qty * unit;
			}
			String status = lines == 0 ? "CANCELLED" : STATUS[i % STATUS.length];
			f.database.insertOrder(id, customerId, createdAt, status, total);
			f.newestFirst.add(new Expected(id, createdAt, status, nameOf(customerId), lines, total));
		}
		f.newestFirst.sort(Comparator.comparing(Expected::createdAt).thenComparingLong(Expected::id).reversed());
		return f;
	}

	/** null when the response is the expected page, else what is wrong. */
	static String compare(Fixture f, AdminOrderController.HttpResponse r, int page, int size, String label) {
		if (r == null || r.status() != 200 || r.body() == null) {
			return label + ": expected 200, got " + (r == null ? "null" : r.status() + " " + r.error());
		}
		OrderPageDto body = r.body();
		int from = Math.min(page * size, f.newestFirst.size());
		int to = Math.min(from + size, f.newestFirst.size());
		List<Expected> expected = f.newestFirst.subList(from, to);
		if (body.items() == null || body.items().size() != expected.size()) {
			return label + ": expected " + expected.size() + " rows, got " + (body.items() == null ? "null" : body.items().size());
		}
		int totalPages = (int) Math.ceil((double) f.newestFirst.size() / size);
		if (body.totalElements() != f.newestFirst.size() || body.totalPages() != totalPages || body.page() != page
				|| body.size() != size) {
			return label + ": paging metadata page=" + body.page() + " size=" + body.size() + " total=" + body.totalElements()
					+ " pages=" + body.totalPages() + ", expected " + page + "/" + size + "/" + f.newestFirst.size() + "/" + totalPages;
		}
		for (int i = 0; i < expected.size(); i++) {
			Expected e = expected.get(i);
			OrderSummaryDto a = body.items().get(i);
			if (a == null || a.id() != e.id()) {
				return label + ": row " + i + " should be order " + e.id() + " (newest first: created_at desc, id desc), got "
						+ (a == null ? "null" : a.id());
			}
			if (!e.createdAt().equals(a.createdAt()) || !e.status().equals(a.status()) || !e.customerName().equals(a.customerName())
					|| e.itemCount() != a.itemCount() || e.totalCents() != a.totalCents()) {
				return label + ": order " + e.id() + " expected " + e + ", got " + a;
			}
		}
		return null;
	}

	static Outcome functional() {
		Fixture f = seed(300, 450);
		AdminOrderController controller = OrderServiceApplication.start(f.database).controller();
		String wrong = compare(f, controller.list(0, 20), 0, 20, "page 0 size 20");
		if (wrong == null) {
			wrong = compare(f, controller.list(1, 200), 1, 200, "page 1 size 200");
		}
		if (wrong == null) {
			wrong = compare(f, controller.list(2, null), 2, 200, "page 2 default size (200), last partial page");
		}
		if (wrong == null) {
			wrong = compare(f, controller.list(9, 100), 9, 100, "page 9 size 100, past the end (empty)");
		}
		if (wrong == null) {
			wrong = compare(f, controller.list(0, 1), 0, 1, "page 0 size 1");
		}
		if (wrong != null) {
			return new Outcome(false, wrong);
		}
		return new Outcome(true, "450 orders over pages of 1, 20, 100 and 200 (default): newest first, customer names, "
				+ "item counts (incl. empty orders), totals and paging all correct");
	}

	/** The incident's root cause, counted: statements per request must not grow with the page size. */
	static Outcome queryCount() {
		Fixture f = seed(8000, 20_000);
		Database db = f.database;
		long s0 = db.statements();
		AdminOrderController controller = OrderServiceApplication.start(db).controller();
		AdminOrderController.HttpResponse small = controller.list(0, 10);
		long s1 = db.statements();
		Map<String, Integer> before = db.statementsBySql();
		AdminOrderController.HttpResponse big = controller.list(7, 200);
		long s2 = db.statements();
		String wrong = compare(f, small, 0, 10, "page 0 size 10");
		if (wrong == null) {
			wrong = compare(f, big, 7, 200, "page 7 size 200");
		}
		if (wrong != null) {
			return new Outcome(false, wrong);
		}
		long q10 = s1 - s0;
		long q200 = s2 - s1;
		String stats = "page of 10: " + q10 + " SQL statements, page of 200: " + q200 + " (" + top(before, db.statementsBySql()) + ")";
		if (q10 > 5 || q200 > 5) {
			return new Outcome(false, stats + "; budget: at most 5 per page, whatever its size");
		}
		return new Outcome(true, stats);
	}

	/** The incident replayed on 20 000 orders: pages of 200 within budget, without reading whole tables. */
	static Outcome page200() {
		Fixture f = seed(8000, 20_000);
		Database db = f.database;
		long s0 = db.statements();
		long r0 = db.rowsFetched();
		AdminOrderController controller = OrderServiceApplication.start(db).controller();
		List<Long> times = new ArrayList<>();
		for (int page = 0; page < 3; page++) {
			long start = System.nanoTime();
			AdminOrderController.HttpResponse r = controller.list(page, 200);
			long ms = (System.nanoTime() - start) / 1_000_000;
			String wrong = compare(f, r, page, 200, "page " + page + " size 200");
			if (wrong != null) {
				return new Outcome(false, wrong);
			}
			times.add(ms);
			if (ms > 800) {
				break; // already far over budget, no need to wait for more pages
			}
		}
		long statements = db.statements() - s0;
		long rows = db.rowsFetched() - r0;
		List<Long> sorted = times.stream().sorted().collect(Collectors.toList());
		long median = sorted.get(sorted.size() / 2);
		String stats = times.size() + " page(s) of 200: " + times + " ms (median " + median + " ms), " + statements
				+ " SQL statements, " + rows + " rows fetched";
		if (times.size() < 3 || median > 400) {
			return new Outcome(false, stats + "; budget: median ≤ 400 ms per page");
		}
		if (rows > 4500) {
			return new Outcome(false, stats + "; budget: ≤ 4500 rows for 3 pages (read only the rows the page shows, not whole tables)");
		}
		return new Outcome(true, stats);
	}

	/** The two statements that ran most during the second request, shortened. */
	static String top(Map<String, Integer> before, Map<String, Integer> after) {
		Map<String, Integer> delta = new HashMap<>();
		after.forEach((sql, n) -> {
			int d = n - before.getOrDefault(sql, 0);
			if (d > 0) {
				delta.put(sql, d);
			}
		});
		return delta.entrySet()
			.stream()
			.sorted(Map.Entry.<String, Integer>comparingByValue().reversed())
			.limit(2)
			.map(e -> e.getValue() + "× " + shorten(e.getKey()))
			.collect(Collectors.joining(", "));
	}

	static String shorten(String sql) {
		int from = sql.indexOf(" from ");
		String tail = from < 0 ? sql : "select … " + sql.substring(from + 1);
		int order = tail.indexOf(" order by");
		return order < 0 ? tail : tail.substring(0, order) + " …";
	}

}
