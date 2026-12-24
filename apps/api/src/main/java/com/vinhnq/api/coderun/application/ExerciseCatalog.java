package com.vinhnq.api.coderun.application;

import com.vinhnq.api.coderun.domain.Exercise;
import com.vinhnq.api.coderun.domain.TestCase;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Properties;
import java.util.Set;
import org.springframework.core.io.Resource;
import org.springframework.core.io.support.PathMatchingResourcePatternResolver;
import org.springframework.stereotype.Component;

/**
 * Runnable exercises, read once from {@code classpath:exercises/<slug>/} (full format: exercises/README.md):
 * <pre>
 *   exercise.properties   title.vi|en, kind, difficulty, minutes, topic, access, lab, order, hint.N.vi|en,
 *                         aiClaim.vi|en (fix-ai only), hiddenNote.N.vi|en (what hidden test N tries), timeLimitMs,
 *                         memoryMb
 *   statement.vi.md       statement.en.md (Markdown)
 *   Main.java             starter code (for fix-ai: the code the AI wrote, bug included)
 *   solution/Main.java    reference solution: leaves the API only once unlocked for the member
 *   examples/N.in|N.out   visible tests, shown with their output
 *   hidden/N.in|N.out     hidden tests: only their verdict leaves the API, plus the note of one that failed
 * </pre>
 * Everything lives in the API jar; the web app reads the public metadata at build time and fetches the rest with the
 * member's session. A malformed exercise fails startup (and ExerciseCatalogTest), never a request.
 */
@Component
public class ExerciseCatalog {

	/** Matches the sandbox worker: at most 20 tests, 1 MB per input; the job directory is a small tmpfs. */
	static final int MAX_TESTS = 20;

	static final int MAX_INPUT = 1024 * 1024;

	static final int MAX_TOTAL_INPUT = 3 * 1024 * 1024;

	/** Below the sandbox's stdout cap (64 KB), so a correct answer can never hit OUTPUT_LIMIT. */
	static final int MAX_EXPECTED_OUTPUT = 48 * 1024;

	/** The roadmap areas of src/lib/taxonomy.ts (the web checks the same list in a test). */
	static final Set<String> TOPICS = Set.of("java-core", "oop-design", "dsa", "database", "api-web", "spring",
			"concurrency", "devops-tooling", "messaging", "system-design", "security");

	static final int MIN_HINTS = 2;

	static final int MAX_HINTS = 3;

	static final int MAX_NOTE = 200;

	private final Map<String, Exercise> exercises;

	public ExerciseCatalog() {
		this("classpath*:exercises/*/exercise.properties");
	}

	ExerciseCatalog(String pattern) {
		Map<String, Exercise> loaded = new LinkedHashMap<>();
		try {
			Resource[] found = new PathMatchingResourcePatternResolver().getResources(pattern);
			java.util.Arrays.sort(found, Comparator.comparing(Resource::getDescription));
			for (Resource properties : found) {
				Exercise exercise = load(properties);
				loaded.put(exercise.slug(), exercise);
			}
		}
		catch (IOException e) {
			throw new UncheckedIOException(e);
		}
		this.exercises = Map.copyOf(loaded);
	}

	public Optional<Exercise> find(String slug) {
		return Optional.ofNullable(exercises.get(slug));
	}

	public List<Exercise> all() {
		return exercises.values()
			.stream()
			.sorted(Comparator.comparingInt((Exercise e) -> e.meta().order()).thenComparing(Exercise::slug))
			.toList();
	}

	static Exercise load(Resource propertiesFile) throws IOException {
		Properties props = new Properties();
		try (InputStream in = propertiesFile.getInputStream()) {
			props.load(new InputStreamReader(in, StandardCharsets.UTF_8));
		}
		String url = propertiesFile.getURL().toString();
		String slug = url.replaceAll("^.*/exercises/([^/]+)/exercise\\.properties$", "$1");
		if (!slug.matches("[a-z0-9-]{1,120}")) {
			throw new IllegalStateException("bad exercise directory " + url);
		}
		Map<String, String> titles = new LinkedHashMap<>();
		Map<String, String> statements = new LinkedHashMap<>();
		for (String locale : List.of("vi", "en")) {
			titles.put(locale, required(props, "title." + locale, slug));
			statements.put(locale, read(propertiesFile.createRelative("statement." + locale + ".md"), slug));
		}
		List<TestCase> examples = tests(propertiesFile, "examples", false, slug);
		List<TestCase> hidden = withNotes(tests(propertiesFile, "hidden", true, slug), props, slug);
		if (examples.isEmpty() || examples.size() + hidden.size() > MAX_TESTS) {
			throw new IllegalStateException(slug + ": need 1.." + MAX_TESTS + " tests with at least one example");
		}
		long total = java.util.stream.Stream.concat(examples.stream(), hidden.stream())
			.mapToLong(t -> t.input().getBytes(StandardCharsets.UTF_8).length)
			.sum();
		if (total > MAX_TOTAL_INPUT) {
			throw new IllegalStateException(slug + ": inputs larger than " + MAX_TOTAL_INPUT + " bytes in all");
		}
		return new Exercise(slug, titles, statements, read(propertiesFile.createRelative("Main.java"), slug), examples,
				hidden, Integer.parseInt(required(props, "timeLimitMs", slug)),
				Integer.parseInt(required(props, "memoryMb", slug)), meta(props, slug),
				read(propertiesFile.createRelative("solution/Main.java"), slug));
	}

	static Exercise.Meta meta(Properties props, String slug) {
		try {
			Exercise.Kind kind = Exercise.Kind.of(props.getProperty("kind", "write").strip());
			Exercise.Difficulty difficulty = Exercise.Difficulty.of(required(props, "difficulty", slug));
			int minutes = Integer.parseInt(required(props, "minutes", slug));
			if (minutes < 1 || minutes > 120) {
				throw new IllegalArgumentException("minutes must be 1..120");
			}
			String topic = required(props, "topic", slug);
			if (!TOPICS.contains(topic)) {
				throw new IllegalArgumentException("topic must be one of " + new java.util.TreeSet<>(TOPICS));
			}
			Exercise.Access access = Exercise.Access.of(required(props, "access", slug));
			String lab = props.getProperty("lab");
			lab = lab == null || lab.isBlank() ? null : lab.strip();
			if (lab != null && !lab.matches("[a-z0-9-]{1,120}")) {
				throw new IllegalArgumentException("lab must be a post slug");
			}
			int order = Integer.parseInt(props.getProperty("order", "1000").strip());
			List<Exercise.Hint> hints = new ArrayList<>();
			for (int n = 1; props.getProperty("hint." + n + ".vi") != null || props.getProperty("hint." + n + ".en") != null; n++) {
				hints.add(new Exercise.Hint(Map.of("vi", required(props, "hint." + n + ".vi", slug), "en",
						required(props, "hint." + n + ".en", slug))));
			}
			if (hints.size() < MIN_HINTS || hints.size() > MAX_HINTS) {
				throw new IllegalArgumentException("need " + MIN_HINTS + ".." + MAX_HINTS + " hints (hint.1.vi, hint.1.en, …)");
			}
			Map<String, String> claims = new LinkedHashMap<>();
			if (kind == Exercise.Kind.FIX_AI) {
				claims.put("vi", required(props, "aiClaim.vi", slug));
				claims.put("en", required(props, "aiClaim.en", slug));
			}
			else if (props.getProperty("aiClaim.vi") != null || props.getProperty("aiClaim.en") != null) {
				throw new IllegalArgumentException("aiClaim is only for kind=fix-ai");
			}
			return new Exercise.Meta(kind, difficulty, minutes, topic, access, lab, order, hints, claims);
		}
		catch (IllegalArgumentException e) {
			throw new IllegalStateException(slug + ": " + e.getMessage(), e);
		}
	}

	/** Every hidden test says what it tries, so a member who fails it learns something; and no note is left over. */
	static List<TestCase> withNotes(List<TestCase> hidden, Properties props, String slug) {
		List<TestCase> tests = new ArrayList<>();
		for (int n = 1; n <= hidden.size(); n++) {
			Map<String, String> note = Map.of("vi", required(props, "hiddenNote." + n + ".vi", slug), "en",
					required(props, "hiddenNote." + n + ".en", slug));
			if (note.values().stream().anyMatch(text -> text.length() > MAX_NOTE)) {
				throw new IllegalStateException(slug + ": hiddenNote." + n + " is longer than " + MAX_NOTE + " characters");
			}
			TestCase test = hidden.get(n - 1);
			tests.add(new TestCase(test.input(), test.expected(), true, note));
		}
		long notes = props.stringPropertyNames().stream().filter(key -> key.startsWith("hiddenNote.")).count();
		if (notes != 2L * hidden.size()) {
			throw new IllegalStateException(slug + ": hiddenNote.N.vi|en must match the " + hidden.size() + " hidden tests");
		}
		return tests;
	}

	private static List<TestCase> tests(Resource base, String dir, boolean hidden, String slug) throws IOException {
		List<TestCase> tests = new ArrayList<>();
		for (int i = 1;; i++) {
			Resource input = base.createRelative(dir + "/" + i + ".in");
			if (!input.exists()) {
				return tests;
			}
			String in = read(input, slug);
			if (in.getBytes(StandardCharsets.UTF_8).length > MAX_INPUT) {
				throw new IllegalStateException(slug + ": " + dir + "/" + i + ".in is larger than 1 MB");
			}
			String out = read(base.createRelative(dir + "/" + i + ".out"), slug);
			if (out.getBytes(StandardCharsets.UTF_8).length > MAX_EXPECTED_OUTPUT) {
				throw new IllegalStateException(slug + ": " + dir + "/" + i + ".out is larger than 48 KB");
			}
			tests.add(new TestCase(in, out, hidden));
		}
	}

	private static String required(Properties props, String key, String slug) {
		String value = props.getProperty(key);
		if (value == null || value.isBlank()) {
			throw new IllegalStateException(slug + ": exercise.properties needs " + key);
		}
		return value.strip();
	}

	private static String read(Resource resource, String slug) throws IOException {
		if (!resource.exists()) {
			throw new IllegalStateException(slug + ": missing " + resource.getFilename());
		}
		try (InputStream in = resource.getInputStream()) {
			return new String(in.readAllBytes(), StandardCharsets.UTF_8);
		}
	}

}
