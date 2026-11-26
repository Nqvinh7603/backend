package com.vinhnq.api.coderun.domain;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Turns a runner's raw facts into verdicts by comparing stdout with the expected output (kept in the API). */
public final class Grader {

	/** How much of an example's input / expected / actual output a client gets back. */
	public static final int SHOWN_OUTPUT = 4 * 1024;

	public static final int SHOWN_STDERR = 2 * 1024;

	public static final int SHOWN_COMPILE_OUTPUT = 8 * 1024;

	private static final Pattern DIAGNOSTIC = Pattern.compile("^(?:/work/src/)?Main\\.java:(\\d+): (error|warning): (.*)$",
			Pattern.MULTILINE);

	private Grader() {
	}

	public static GradedRun grade(List<TestCase> tests, RawRun raw) {
		String compileOutput = raw.compile().output() == null ? "" : raw.compile().output().replace("/work/src/Main.java", "Main.java");
		List<GradedRun.Diagnostic> diagnostics = diagnostics(compileOutput);
		List<GradedRun.GradedTest> graded = new ArrayList<>();
		int passed = 0;
		for (int i = 0; i < tests.size(); i++) {
			TestCase test = tests.get(i);
			RawRun.Test result = raw.compile().ok() && i < raw.tests().size() ? raw.tests().get(i) : null;
			Verdict verdict = result == null ? Verdict.NOT_RUN : verdict(test, result);
			if (verdict == Verdict.PASSED) {
				passed++;
			}
			long time = result == null ? 0 : result.timeMs();
			long memory = result == null ? 0 : result.memoryKb();
			if (test.hidden()) {
				graded.add(new GradedRun.GradedTest(i, true, verdict, time, memory, null, null, null, null));
			}
			else {
				graded.add(new GradedRun.GradedTest(i, false, verdict, time, memory, cut(test.input(), SHOWN_OUTPUT),
						cut(test.expected(), SHOWN_OUTPUT), result == null ? null : cut(result.stdout(), SHOWN_OUTPUT),
						result == null ? null : cut(result.stderr(), SHOWN_STDERR)));
			}
		}
		boolean compiled = raw.compile().ok();
		return new GradedRun(compiled, diagnostics, compiled ? "" : cut(compileOutput, SHOWN_COMPILE_OUTPUT), graded,
				passed, tests.size(), compiled && passed == tests.size());
	}

	static Verdict verdict(TestCase test, RawRun.Test result) {
		String stderr = result.stderr() == null ? "" : result.stderr();
		if (result.timedOut()) {
			return Verdict.TIME_LIMIT;
		}
		if (result.outputExceeded()) {
			return Verdict.OUTPUT_LIMIT;
		}
		// 137 = SIGKILL that was not our timeout: the cgroup OOM killer.
		if (stderr.contains("java.lang.OutOfMemoryError") || result.exit() == 137) {
			return Verdict.MEMORY_LIMIT;
		}
		if (result.exit() != 0) {
			return Verdict.RUNTIME_ERROR;
		}
		return normalize(result.stdout()).equals(normalize(test.expected())) ? Verdict.PASSED : Verdict.WRONG_ANSWER;
	}

	/** CRLF → LF, trailing spaces of each line and trailing blank lines do not count. */
	public static String normalize(String output) {
		if (output == null) {
			return "";
		}
		String[] lines = output.replace("\r\n", "\n").replace('\r', '\n').split("\n", -1);
		StringBuilder out = new StringBuilder(output.length());
		for (String line : lines) {
			out.append(line.stripTrailing()).append('\n');
		}
		int end = out.length();
		while (end > 0 && out.charAt(end - 1) == '\n') {
			end--;
		}
		return out.substring(0, end);
	}

	static List<GradedRun.Diagnostic> diagnostics(String compileOutput) {
		List<GradedRun.Diagnostic> list = new ArrayList<>();
		Matcher matcher = DIAGNOSTIC.matcher(compileOutput);
		while (matcher.find() && list.size() < 30) {
			list.add(new GradedRun.Diagnostic(Integer.parseInt(matcher.group(1)), matcher.group(2), matcher.group(3).strip()));
		}
		return list;
	}

	static String cut(String text, int max) {
		if (text == null) {
			return null;
		}
		return text.length() <= max ? text : text.substring(0, max) + "\n… (" + (text.length() - max) + " more characters)";
	}

}
