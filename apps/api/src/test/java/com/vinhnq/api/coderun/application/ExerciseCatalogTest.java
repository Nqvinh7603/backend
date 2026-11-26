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
 * Every exercise is consistent: the reference solution (src/test/resources/exercise-solutions) passes all tests,
 * and the starter code compiles but is not accepted. Runs on the local JDK, not the sandbox.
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
			assertThat(e.timeLimitMs()).isBetween(500, 10_000);
			assertThat(e.memoryMb()).isBetween(32, 256);
			assertThat(e.starter()).contains("public class Main");
		}
	}

	@TestFactory
	Stream<DynamicTest> reference_solution_passes_and_starter_does_not() {
		return CATALOG.all().stream().map(e -> DynamicTest.dynamicTest(e.slug(), () -> {
			Path solution = Path.of("src/test/resources/exercise-solutions", e.slug(), "Main.java");
			GradedRun reference = runLocally(e, Files.readString(solution), tmp.resolve(e.slug() + "-ref"));
			assertThat(reference.tests()).allSatisfy(t -> assertThat(t.verdict()).as("test %d", t.index()).isEqualTo(Verdict.PASSED));
			assertThat(reference.accepted()).isTrue();
			GradedRun starter = runLocally(e, e.starter(), tmp.resolve(e.slug() + "-starter"));
			assertThat(starter.compiled()).as(starter.compileOutput()).isTrue();
			assertThat(starter.accepted()).isFalse();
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
				Process p = new ProcessBuilder(java, "-Xmx" + exercise.memoryMb() + "m", "-cp", dir.toString(), "Main")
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
