package com.vinhnq.api.coderun.domain;

import java.util.List;

/**
 * The verdicts a user sees. Hidden tests carry only verdict, time and memory: never their input, expected output,
 * stdout or stderr (a submission could print the hidden input it was given).
 */
public record GradedRun(boolean compiled, List<Diagnostic> diagnostics, String compileOutput, List<GradedTest> tests,
		int passed, int total, boolean accepted) {

	public GradedRun {
		diagnostics = List.copyOf(diagnostics);
		tests = List.copyOf(tests);
	}

	public record Diagnostic(int line, String severity, String message) {
	}

	public record GradedTest(int index, boolean hidden, Verdict verdict, long timeMs, long memoryKb, String input,
			String expected, String stdout, String stderr) {
	}

}
