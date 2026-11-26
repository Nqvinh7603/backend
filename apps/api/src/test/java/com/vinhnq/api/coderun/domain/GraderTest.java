package com.vinhnq.api.coderun.domain;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import org.junit.jupiter.api.Test;

class GraderTest {

	static RawRun.Test ok(String stdout) {
		return new RawRun.Test(0, 10, 100, false, false, stdout, "");
	}

	static GradedRun grade(TestCase test, RawRun.Test result) {
		return Grader.grade(List.of(test), new RawRun(new RawRun.Compile(true, 1, false, ""), List.of(result)));
	}

	@Test
	void trailing_whitespace_and_line_endings_do_not_matter_but_content_does() {
		TestCase test = new TestCase("in", "1\n2\n", false);
		assertThat(grade(test, ok("1  \r\n2\r\n\r\n")).tests().getFirst().verdict()).isEqualTo(Verdict.PASSED);
		assertThat(grade(test, ok("1\n 2\n")).tests().getFirst().verdict()).isEqualTo(Verdict.WRONG_ANSWER);
		assertThat(grade(test, ok("12\n")).tests().getFirst().verdict()).isEqualTo(Verdict.WRONG_ANSWER);
	}

	@Test
	void limits_and_crashes_win_over_output() {
		TestCase test = new TestCase("in", "x", false);
		assertThat(grade(test, new RawRun.Test(137, 3000, 0, true, false, "x", "")).tests().getFirst().verdict()).isEqualTo(Verdict.TIME_LIMIT);
		assertThat(grade(test, new RawRun.Test(137, 30, 0, false, true, "x", "")).tests().getFirst().verdict()).isEqualTo(Verdict.OUTPUT_LIMIT);
		assertThat(grade(test, new RawRun.Test(1, 30, 0, false, false, "", "java.lang.OutOfMemoryError: Java heap space")).tests().getFirst().verdict())
			.isEqualTo(Verdict.MEMORY_LIMIT);
		assertThat(grade(test, new RawRun.Test(137, 30, 0, false, false, "x", "")).tests().getFirst().verdict()).isEqualTo(Verdict.MEMORY_LIMIT);
		assertThat(grade(test, new RawRun.Test(3, 30, 0, false, false, "x", "")).tests().getFirst().verdict()).isEqualTo(Verdict.RUNTIME_ERROR);
	}

	@Test
	void hidden_tests_reveal_only_their_verdict_and_missing_results_are_not_run() {
		List<TestCase> tests = List.of(new TestCase("a", "A", false), new TestCase("secret-in", "secret-out", true),
				new TestCase("b", "B", true));
		GradedRun run = Grader.grade(tests, new RawRun(new RawRun.Compile(true, 1, false, ""),
				List.of(ok("A"), new RawRun.Test(0, 5, 1, false, false, "secret-in leaked", "secret-in"))));
		assertThat(run.tests().get(1).verdict()).isEqualTo(Verdict.WRONG_ANSWER);
		assertThat(run.tests().get(1).input()).isNull();
		assertThat(run.tests().get(1).stdout()).isNull();
		assertThat(run.tests().get(1).stderr()).isNull();
		assertThat(run.tests().get(1).expected()).isNull();
		assertThat(run.tests().get(2).verdict()).isEqualTo(Verdict.NOT_RUN);
		assertThat(run.accepted()).isFalse();
		assertThat(run.passed()).isEqualTo(1);
	}

	@Test
	void compile_errors_become_line_diagnostics() {
		GradedRun run = Grader.grade(List.of(new TestCase("", "", false)), new RawRun(new RawRun.Compile(false, 1, false,
				"/work/src/Main.java:7: error: ';' expected\n        int x = 1\n                 ^\n/work/src/Main.java:12: error: cannot find symbol\n2 errors\n"), List.of()));
		assertThat(run.compiled()).isFalse();
		assertThat(run.diagnostics()).extracting(GradedRun.Diagnostic::line).containsExactly(7, 12);
		assertThat(run.diagnostics().getFirst().message()).isEqualTo("';' expected");
		assertThat(run.compileOutput()).startsWith("Main.java:7: error");
		assertThat(run.tests().getFirst().verdict()).isEqualTo(Verdict.NOT_RUN);
	}

}
