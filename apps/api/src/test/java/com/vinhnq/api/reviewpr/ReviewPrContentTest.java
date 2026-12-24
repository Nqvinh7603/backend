package com.vinhnq.api.reviewpr;

import static org.assertj.core.api.Assertions.assertThat;

import com.vinhnq.api.reviewpr.application.ReviewPrCatalog;
import com.vinhnq.api.reviewpr.domain.DiffLine;
import com.vinhnq.api.reviewpr.domain.ReviewExercise;
import java.io.IOException;
import java.io.StringWriter;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.Stream;
import javax.tools.DiagnosticCollector;
import javax.tools.JavaCompiler;
import javax.tools.JavaFileObject;
import javax.tools.StandardJavaFileManager;
import javax.tools.ToolProvider;
import org.junit.jupiter.api.DynamicTest;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestFactory;
import org.junit.jupiter.api.io.TempDir;

/**
 * The shipped exercises: they load (the catalog checks both locales, markers on changed lines, 2-5 issues, severities, fixes, senior review and
 * related questions), and both the old and the new version of every PR compile with javac against the API's own
 * classpath plus a few stubs (Kafka, Redis: src/test/resources/review-pr-stubs). A typo in an exercise fails here,
 * not in front of a learner. The web checks that related questions exist (features/review-pr/content.test.ts).
 */
class ReviewPrContentTest {

	static final Path CONTENT = Path.of("src/main/resources/review-pr");

	static final Path STUBS = Path.of("src/test/resources/review-pr-stubs");

	@TempDir
	Path out;

	@Test
	void givenShippedContent_whenLoaded_thenThirtyExercisesTenPerLevelEasyToHardWithIssuesOnChangedLines() {
		List<ReviewExercise> all = new ReviewPrCatalog().all();

		assertThat(all).hasSize(30);
		assertThat(all).extracting(ReviewExercise::level)
			.isSortedAccordingTo(Enum::compareTo)
			.contains(ReviewExercise.Level.JUNIOR, ReviewExercise.Level.MID, ReviewExercise.Level.SENIOR);
		for (ReviewExercise.Level level : ReviewExercise.Level.values()) {
			assertThat(all).as(level + " exercises").filteredOn(e -> e.level() == level).hasSize(10);
		}
		assertThat(all).extracting(ReviewExercise::order).doesNotHaveDuplicates();
		// A PR with a HIGH issue is one to block: most of them, so "Approve" is rarely the right call.
		assertThat(all).filteredOn(ReviewExercise::hasBlocker).hasSizeGreaterThanOrEqualTo(26);
		for (ReviewExercise e : all) {
			assertThat(e.seniorReview().vi()).as(e.slug() + " senior review").isNotBlank();
			int changed = e.files()
				.stream()
				.mapToInt(f -> (int) f.lines().stream().filter(l -> l.kind() == DiffLine.Kind.ADD).count())
				.sum();
			assertThat(changed).as(e.slug() + " changed lines").isBetween(10, 150);
			for (ReviewExercise.PlantedIssue issue : e.issues()) {
				assertThat(issue.locations()).as(e.slug() + "/" + issue.id()).isNotEmpty();
				assertThat(issue.fix()).as(e.slug() + "/" + issue.id() + " fix").isNotBlank();
			}
			assertThat(e.cleared()).as(e.slug() + ": lines people suspect although they are right")
				.isNotEmpty()
				.allSatisfy(c -> assertThat(c.why().en()).isNotEqualTo(c.why().vi()));
			// Distractors: not every added line is part of an issue.
			long flagged = e.issues()
				.stream()
				.flatMap(i -> i.locations().stream())
				.mapToLong(l -> l.to() - l.from() + 1)
				.sum();
			assertThat(flagged).as(e.slug() + " flagged lines").isLessThan(changed / 2);
		}
	}

	@TestFactory
	Stream<DynamicTest> everyPrCompilesBeforeAndAfter() throws IOException {
		try (Stream<Path> dirs = Files.list(CONTENT)) {
			// The old version only exists when the PR changes files (a PR made of new files has no "before").
			return dirs.filter(Files::isDirectory)
				.sorted()
				.toList()
				.stream()
				.flatMap(dir -> Files.isDirectory(dir.resolve("before"))
						? Stream.of(DynamicTest.dynamicTest(dir.getFileName() + " (after)", () -> compile(dir, "after")),
								DynamicTest.dynamicTest(dir.getFileName() + " (before)", () -> compile(dir, "before")))
						: Stream.of(DynamicTest.dynamicTest(dir.getFileName() + " (after)", () -> compile(dir, "after"))));
		}
	}

	private void compile(Path exercise, String side) throws IOException {
		List<Path> sources = new ArrayList<>(javaFiles(STUBS));
		List<Path> shown = javaFiles(exercise.resolve(side));
		List<Path> support = javaFiles(exercise.resolve("support"));
		sources.addAll(shown);
		sources.addAll(support);
		JavaCompiler javac = ToolProvider.getSystemJavaCompiler();
		DiagnosticCollector<JavaFileObject> diagnostics = new DiagnosticCollector<>();
		StringWriter log = new StringWriter();
		try (StandardJavaFileManager files = javac.getStandardFileManager(diagnostics, null, null)) {
			Path classes = Files.createDirectories(out.resolve(exercise.getFileName() + "-" + side));
			List<String> options = List.of("-proc:none", "--release", "21", "-Xlint:none", "-classpath",
					System.getProperty("java.class.path"), "-d", classes.toString());
			boolean ok = javac.getTask(log, files, diagnostics, options, null, files.getJavaFileObjectsFromPaths(sources))
				.call();
			assertThat(ok).as(exercise.getFileName() + " (" + side + ") does not compile:\n"
					+ diagnostics.getDiagnostics().stream().map(Object::toString).reduce("", (a, b) -> a + b + "\n") + log)
				.isTrue();
		}
	}

	private static List<Path> javaFiles(Path root) {
		if (!Files.isDirectory(root)) {
			return List.of();
		}
		try (Stream<Path> walk = Files.walk(root)) {
			return walk.filter(p -> p.toString().endsWith(".java")).sorted().toList();
		}
		catch (IOException e) {
			throw new UncheckedIOException(e);
		}
	}

}
