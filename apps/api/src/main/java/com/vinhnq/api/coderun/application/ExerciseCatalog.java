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
import org.springframework.core.io.Resource;
import org.springframework.core.io.support.PathMatchingResourcePatternResolver;
import org.springframework.stereotype.Component;

/**
 * Runnable exercises, read once from {@code classpath:exercises/<slug>/}:
 * <pre>
 *   exercise.properties   title.vi, title.en, timeLimitMs, memoryMb
 *   statement.vi.md       statement.en.md (Markdown)
 *   Main.java             starter code
 *   examples/N.in|N.out   visible tests, shown with their output
 *   hidden/N.in|N.out     hidden tests: only their verdict ever leaves the API
 * </pre>
 * Everything lives in the API jar; the web app fetches the public part with the member's session.
 */
@Component
public class ExerciseCatalog {

	/** Matches the sandbox worker: at most 20 tests, 1 MB per input; the job directory is a small tmpfs. */
	static final int MAX_TESTS = 20;

	static final int MAX_INPUT = 1024 * 1024;

	static final int MAX_TOTAL_INPUT = 3 * 1024 * 1024;

	/** Below the sandbox's stdout cap (64 KB), so a correct answer can never hit OUTPUT_LIMIT. */
	static final int MAX_EXPECTED_OUTPUT = 48 * 1024;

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
		return exercises.values().stream().sorted(Comparator.comparing(Exercise::slug)).toList();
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
		List<TestCase> hidden = tests(propertiesFile, "hidden", true, slug);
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
				Integer.parseInt(required(props, "memoryMb", slug)));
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
