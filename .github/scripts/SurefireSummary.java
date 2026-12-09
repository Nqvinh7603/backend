// Bảng thời gian test cho job summary của CI (Markdown ra stdout):
//   java .github/scripts/SurefireSummary.java <thư mục surefire-reports> [thư mục test-contexts] [số giây cả bước]
// - Tổng: số test, lỗi, bỏ qua, tổng giây các lớp (cộng mọi fork, nên lớn hơn thời gian thực khi chạy song song).
// - 20 lớp test chậm nhất.
// - Tổng theo Spring context (apps/api ContextTimingListener ghi target/test-contexts/fork-<n>.tsv): mỗi context một dòng,
//   gồm thời gian dựng context và tổng thời gian các lớp chạy trên nó. Lớp không dùng Spring gộp vào "(không Spring)".
import java.nio.file.*;
import java.util.*;
import java.util.regex.*;
import java.util.stream.*;

record Suite(String name, double seconds, int tests, int failed, int skipped) {}

record Ctx(String fork, String label, long buildMs) {}

record Case(String cls, String name, double seconds) {}

void main(String[] args) throws Exception {
	Path reports = Path.of(args[0]);
	Path contexts = args.length > 1 ? Path.of(args[1]) : null;
	String wall = args.length > 2 ? args[2] : null;
	Pattern head = Pattern.compile("<testsuite\\b[^>]*>");
	Pattern testcase = Pattern.compile("<testcase\\b[^>]*>");
	List<Suite> suites = new ArrayList<>();
	List<Case> cases = new ArrayList<>();
	try (Stream<Path> files = Files.list(reports)) {
		for (Path f : files.filter(p -> p.getFileName().toString().matches("TEST-.*\\.xml")).sorted().toList()) {
			String xml = Files.readString(f);
			Matcher tc = testcase.matcher(xml);
			while (tc.find()) {
				String t = tc.group();
				cases.add(new Case(attr(t, "classname"), attr(t, "name"), Double.parseDouble(attr(t, "time").replace(",", ""))));
			}
			Matcher m = head.matcher(xml);
			if (!m.find()) continue;
			String tag = m.group();
			suites.add(new Suite(attr(tag, "name"), Double.parseDouble(attr(tag, "time").replace(",", "")),
					Integer.parseInt(attr(tag, "tests")),
					Integer.parseInt(attr(tag, "failures")) + Integer.parseInt(attr(tag, "errors")),
					Integer.parseInt(attr(tag, "skipped"))));
		}
	}
	// lớp test → context (fork, nhãn, ms dựng nếu lớp này dựng nó)
	Map<String, Ctx> byClass = new HashMap<>();
	Map<String, Long> buildMs = new LinkedHashMap<>();
	if (contexts != null && Files.isDirectory(contexts)) {
		try (Stream<Path> files = Files.list(contexts)) {
			for (Path f : files.sorted().toList()) {
				String fork = f.getFileName().toString().replaceAll("\\.tsv$", "");
				for (String line : Files.readAllLines(f)) {
					String[] c = line.split("\t");
					if (c.length < 3) continue;
					Ctx ctx = new Ctx(fork, c[1], Long.parseLong(c[2]));
					byClass.put(c[0], ctx);
					buildMs.merge(fork + "\t" + c[1], ctx.buildMs(), Long::sum);
				}
			}
		}
	}
	int tests = suites.stream().mapToInt(Suite::tests).sum();
	int failed = suites.stream().mapToInt(Suite::failed).sum();
	int skipped = suites.stream().mapToInt(Suite::skipped).sum();
	double total = suites.stream().mapToDouble(Suite::seconds).sum();
	System.out.println("### API tests: thời gian");
	System.out.printf("%d test trong %d lớp, %d lỗi, %d bỏ qua. Tổng thời gian các lớp: %.0f s%s.%n%n", tests,
			suites.size(), failed, skipped, total, wall == null ? "" : "; cả bước (thời gian thực): " + wall + " s");
	System.out.println("<details><summary>20 lớp chậm nhất</summary>\n");
	System.out.println("| Lớp | Test | Giây | Context |\n|---|--:|--:|---|");
	suites.stream().sorted(Comparator.comparingDouble(Suite::seconds).reversed()).limit(20).forEach(s -> {
		Ctx c = byClass.get(s.name());
		System.out.printf("| %s | %d | %.1f | %s |%n", shortName(s.name()), s.tests(), s.seconds(),
				c == null ? "(không Spring)" : c.fork() + " " + shortName(c.label()));
	});
	System.out.println("\n</details>\n");
	System.out.println("<details><summary>20 test chậm nhất</summary>\n");
	System.out.println("| Lớp | Test | Giây |\n|---|---|--:|");
	cases.stream().sorted(Comparator.comparingDouble(Case::seconds).reversed()).limit(20)
		.forEach(c -> System.out.printf("| %s | %s | %.2f |%n", shortName(c.cls()), c.name(), c.seconds()));
	System.out.println("\n</details>\n");
	// Tổng theo context
	Map<String, double[]> perCtx = new LinkedHashMap<>(); // [lớp, test, giây]
	for (Suite s : suites) {
		Ctx c = byClass.get(s.name());
		String key = c == null ? "-\t(không Spring)" : c.fork() + "\t" + c.label();
		double[] v = perCtx.computeIfAbsent(key, k -> new double[3]);
		v[0]++;
		v[1] += s.tests();
		v[2] += s.seconds();
	}
	System.out.printf("<details><summary>Theo Spring context (%d context)</summary>%n%n",
			perCtx.keySet().stream().filter(k -> !k.startsWith("-\t")).count());
	System.out.println("| Fork | Context (lớp dựng nó) | Lớp | Test | Dựng context (s) | Tổng giây các lớp |\n|---|---|--:|--:|--:|--:|");
	perCtx.entrySet().stream().sorted((a, b) -> Double.compare(b.getValue()[2], a.getValue()[2])).forEach(e -> {
		String[] k = e.getKey().split("\t");
		double[] v = e.getValue();
		Long ms = buildMs.get(e.getKey());
		System.out.printf("| %s | %s | %.0f | %.0f | %s | %.1f |%n", k[0], shortName(k[1]), v[0], v[1],
				ms == null ? "" : String.format("%.1f", ms / 1000.0), v[2]);
	});
	System.out.println("\n</details>");
}

static String attr(String tag, String name) {
	Matcher m = Pattern.compile("\\b" + name + "=\"([^\"]*)\"").matcher(tag);
	return m.find() ? m.group(1) : "0";
}

static String shortName(String cls) {
	return cls.replaceFirst("^com\\.vinhnq\\.api\\.", "");
}
