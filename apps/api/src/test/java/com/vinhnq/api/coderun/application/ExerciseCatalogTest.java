package com.vinhnq.api.coderun.application;

import static org.assertj.core.api.Assertions.assertThat;

import com.vinhnq.api.coderun.domain.Exercise;
import com.vinhnq.api.coderun.domain.GradedRun;
import com.vinhnq.api.coderun.domain.Grader;
import com.vinhnq.api.coderun.domain.RawRun;
import com.vinhnq.api.coderun.domain.RunMode;
import com.vinhnq.api.coderun.domain.TestCase;
import com.vinhnq.api.coderun.domain.Verdict;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.TimeUnit;
import java.util.stream.Stream;
import javax.tools.ToolProvider;
import org.junit.jupiter.api.DynamicTest;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestFactory;
import org.junit.jupiter.api.io.TempDir;

/**
 * Every exercise is consistent (CI runs this in {@code ./mvnw verify}): the reference solution (solution/Main.java)
 * passes every test; the starter compiles, is not accepted and fails at least one hidden test; for fix-ai the
 * starter passes the examples (the AI "tested" it) so only the hidden tests expose the bug. Runs on the local JDK,
 * not the sandbox, so the same exercise must also stay well inside its time limit there.
 */
class ExerciseCatalogTest {

	static final ExerciseCatalog CATALOG = new ExerciseCatalog();

	@TempDir
	Path tmp;

	@Test
	void pilot_exercises_are_loaded_with_both_languages_and_hidden_tests() {
		assertThat(CATALOG.all()).extracting(Exercise::slug)
			.contains("bat-bien-equals-hashcode-va-final", "ke-thua-dong-goi-va-da-hinh", "exception-trong-java",
					"java-collections-ben-trong-jdk");
		for (Exercise e : CATALOG.all()) {
			assertThat(e.title("vi")).isNotBlank();
			assertThat(e.title("en")).isNotBlank().isNotEqualTo(e.title("vi"));
			assertThat(e.statement("en")).isNotBlank();
			assertThat(e.examples()).isNotEmpty().allMatch(t -> !t.hidden());
			assertThat(e.hidden()).isNotEmpty().allMatch(TestCase::hidden);
			assertThat(e.hidden()).extracting(TestCase::note)
				.as("%s: every hidden test has its own note", e.slug())
				.doesNotHaveDuplicates()
				.allSatisfy(note -> assertThat(note.get("en")).isNotEqualTo(note.get("vi")));
			assertThat(e.examples()).allMatch(t -> t.note().isEmpty());
			assertThat(e.timeLimitMs()).isBetween(500, 10_000);
			assertThat(e.memoryMb()).isBetween(32, 256);
			// Lessons for beginners start with a plain "void main()" (JEP 512), which javac puts in a class named after the file.
			String entry = e.slug().startsWith("hoc-") ? "void main()" : "public class Main";
			assertThat(e.starter()).contains(entry);
			assertThat(e.solution()).contains(entry).isNotEqualTo(e.starter());
			Exercise.Meta meta = e.meta();
			assertThat(meta.minutes()).isBetween(1, 120);
			assertThat(meta.hints()).hasSizeBetween(2, 3)
				.allSatisfy(h -> assertThat(h.text("en")).isNotBlank().isNotEqualTo(h.text("vi")));
			if (meta.kind() == Exercise.Kind.FIX_AI) {
				assertThat(meta.aiClaim("vi")).isNotBlank();
				assertThat(meta.aiClaim("en")).isNotBlank().isNotEqualTo(meta.aiClaim("vi"));
			}
			else {
				assertThat(meta.aiClaim("vi")).isNull();
			}
		}
	}

	@Test
	void lab_exercises_keep_their_slug_and_standalone_ones_have_no_lab() {
		assertThat(CATALOG.find("exception-trong-java").orElseThrow().meta().lab()).isEqualTo("exception-trong-java");
		assertThat(CATALOG.all()).filteredOn(e -> e.meta().kind() == Exercise.Kind.FIX_AI).hasSizeGreaterThanOrEqualTo(6)
			.allSatisfy(e -> assertThat(e.meta().lab()).isNull());
		assertThat(CATALOG.all()).extracting(e -> e.meta().order()).isSorted();
	}

	@Test
	void malformed_metadata_is_rejected_at_startup() {
		java.util.Properties ok = new java.util.Properties();
		ok.putAll(java.util.Map.of("kind", "fix-ai", "difficulty", "easy", "minutes", "10", "topic", "java-core",
				"access", "free", "hint.1.vi", "a", "hint.1.en", "b", "hint.2.vi", "c", "hint.2.en", "d"));
		ok.put("aiClaim.vi", "x");
		ok.put("aiClaim.en", "y");
		assertThat(ExerciseCatalog.meta(ok, "ok").kind()).isEqualTo(Exercise.Kind.FIX_AI);
		for (String[] bad : new String[][] { { "difficulty", "senior" }, { "topic", "kafka" }, { "access", "vip" },
				{ "minutes", "0" }, { "kind", "quiz" }, { "aiClaim.en", "" } }) {
			java.util.Properties props = (java.util.Properties) ok.clone();
			props.put(bad[0], bad[1]);
			org.assertj.core.api.Assertions.assertThatThrownBy(() -> ExerciseCatalog.meta(props, "bad"))
				.as("%s=%s", bad[0], bad[1])
				.isInstanceOf(IllegalStateException.class)
				.hasMessageStartingWith("bad: ");
		}
		java.util.Properties oneHint = (java.util.Properties) ok.clone();
		oneHint.remove("hint.2.vi");
		oneHint.remove("hint.2.en");
		org.assertj.core.api.Assertions.assertThatThrownBy(() -> ExerciseCatalog.meta(oneHint, "bad"))
			.hasMessageContaining("hints");
	}

	@Test
	void a_hidden_test_without_a_note_or_a_note_without_a_test_is_rejected_at_startup() {
		List<TestCase> two = List.of(new TestCase("a", "A", true), new TestCase("b", "B", true));
		java.util.Properties props = new java.util.Properties();
		props.putAll(java.util.Map.of("hiddenNote.1.vi", "một", "hiddenNote.1.en", "one", "hiddenNote.2.vi", "hai",
				"hiddenNote.2.en", "two"));
		assertThat(ExerciseCatalog.withNotes(two, props, "ok")).extracting(t -> t.note().get("en")).containsExactly("one", "two");
		org.assertj.core.api.Assertions.assertThatThrownBy(() -> ExerciseCatalog.withNotes(two.subList(0, 1), props, "bad"))
			.hasMessageContaining("must match the 1 hidden tests");
		props.remove("hiddenNote.2.en");
		org.assertj.core.api.Assertions.assertThatThrownBy(() -> ExerciseCatalog.withNotes(two, props, "bad"))
			.hasMessageContaining("hiddenNote.2.en");
		props.put("hiddenNote.2.en", "x".repeat(ExerciseCatalog.MAX_NOTE + 1));
		org.assertj.core.api.Assertions.assertThatThrownBy(() -> ExerciseCatalog.withNotes(two, props, "bad"))
			.hasMessageContaining("longer than");
	}

	@TestFactory
	Stream<DynamicTest> reference_solution_passes_and_starter_does_not() {
		return CATALOG.all().stream().map(e -> DynamicTest.dynamicTest(e.slug(), () -> {
			GradedRun reference = runLocally(e, e.solution(), tmp.resolve(e.slug() + "-ref"));
			assertThat(reference.tests()).allSatisfy(t -> assertThat(t.verdict()).as("test %d", t.index()).isEqualTo(Verdict.PASSED));
			assertThat(reference.accepted()).isTrue();
			GradedRun starter = runLocally(e, e.starter(), tmp.resolve(e.slug() + "-starter"));
			assertThat(starter.compiled()).as(starter.compileOutput()).isTrue();
			assertThat(starter.accepted()).isFalse();
			assertThat(starter.tests()).as("starter must fail at least one hidden test")
				.anyMatch(t -> t.hidden() && t.verdict() != Verdict.PASSED);
			if (e.meta().kind() == Exercise.Kind.FIX_AI) {
				assertThat(starter.tests()).as("fix-ai: the AI's code passes the examples")
					.filteredOn(t -> !t.hidden())
					.allSatisfy(t -> assertThat(t.verdict()).isEqualTo(Verdict.PASSED));
			}
		}));
	}

	GradedRun runLocally(Exercise exercise, String source, Path dir) throws Exception {
		Files.createDirectories(dir);
		Path file = dir.resolve("Main.java");
		Files.writeString(file, source);
		ByteArrayOutputStream compileOut = new ByteArrayOutputStream();
		int rc = ToolProvider.getSystemJavaCompiler().run(null, compileOut, compileOut, "-d", dir.toString(), file.toString());
		List<TestCase> tests = exercise.testsFor(RunMode.SUBMIT);
		List<RawRun.Test> results = new ArrayList<>();
		if (rc == 0) {
			String java = ProcessHandle.current().info().command().orElse("java");
			for (TestCase test : tests) {
				Path input = Files.writeString(dir.resolve("in.txt"), test.input());
				long start = System.nanoTime();
				// Same JVM flags as the sandbox runs submissions with (apps/sandbox/src/Worker.java): C1 only, no perf
				// data file, CDS on. Closer to production, and each of the few hundred short JVMs starts much faster.
				Process p = new ProcessBuilder(java, "-Xmx" + exercise.memoryMb() + "m", "-Xms8m", "-Xss4m",
						"-XX:MaxMetaspaceSize=48m", "-XX:MaxDirectMemorySize=8m", "-XX:+UseSerialGC",
						"-XX:TieredStopAtLevel=1", "-XX:CICompilerCount=1", "-XX:-UsePerfData", "-Xshare:auto",
						"-Xlog:disable", "--illegal-native-access=deny", "--sun-misc-unsafe-memory-access=deny",
						"-Dfile.encoding=UTF-8", "-Dstdout.encoding=UTF-8", "-Dstdin.encoding=UTF-8", "-cp", dir.toString(), "Main")
					.redirectInput(input.toFile())
					.redirectError(ProcessBuilder.Redirect.DISCARD)
					.start();
				byte[] out = p.getInputStream().readAllBytes();
				boolean finished = p.waitFor(20, TimeUnit.SECONDS);
				results.add(new RawRun.Test(finished ? p.exitValue() : -1, (System.nanoTime() - start) / 1_000_000, 0,
						!finished, false, new String(out, StandardCharsets.UTF_8), ""));
			}
		}
		return Grader.grade(tests, new RawRun(new RawRun.Compile(rc == 0, 0, false, compileOut.toString()), results));
	}

}
