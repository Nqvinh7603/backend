package com.vinhnq.api.incidentlab.domain;

import com.vinhnq.api.coderun.domain.RawRun;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Reads a verification's raw sandbox output. The hidden harness runs one check per sandbox test (its own JVM, stdin
 * {@code <checkId>\n<nonce>\n}) and prints exactly one line {@code @@CHECK <id> PASS|FAIL <token> <detail>}.
 * <p>
 * The member's code runs in the same JVM and can print anything, so a verdict counts only with the right
 * {@code token = sha256(nonce:id:status)}: the nonce is read by the harness into a local variable before any lab class
 * is loaded, is different for every verification and never leaves the API. A check without a valid line failed
 * (crash, time-out, OutOfMemoryError…), and the reason is derived from the raw facts.
 */
public final class VerifyGrader {

	public static final String PREFIX = "@@CHECK ";

	static final int SHOWN_OUTPUT = 2 * 1024;

	static final int SHOWN_COMPILE_OUTPUT = 8 * 1024;

	private static final Pattern VERDICT = Pattern.compile("^@@CHECK (\\S+) (PASS|FAIL) ([0-9a-f]{24})(?: (.*))?$");

	private static final Pattern DIAGNOSTIC = Pattern.compile("^(?:/work/src/)?Main\\.java:(\\d+): (error|warning): (.*)$");

	private static final Pattern LOCATION = Pattern.compile("(?:/work/src/)?Main\\.java:(\\d+):");

	/** What the member sees for code they cannot see (the harness). */
	public static final String HIDDEN_PATH = "(verify harness)";

	private VerifyGrader() {
	}

	public record Diagnostic(String path, int line, String severity, String message) {
	}

	public record CheckOutcome(String id, boolean passed, String detail, String output, long timeMs) {
	}

	public record Result(boolean compiled, List<Diagnostic> diagnostics, String compileOutput,
			List<CheckOutcome> checks, boolean fixed) {

		public Result {
			diagnostics = List.copyOf(diagnostics);
			checks = List.copyOf(checks);
		}

	}

	/** The stdin of check {@code id}. */
	public static String input(String checkId, String nonce) {
		return checkId + "\n" + nonce + "\n";
	}

	public static String token(String nonce, String checkId, boolean pass) {
		try {
			byte[] digest = MessageDigest.getInstance("SHA-256")
				.digest((nonce + ":" + checkId + ":" + (pass ? "PASS" : "FAIL")).getBytes(StandardCharsets.UTF_8));
			return HexFormat.of().formatHex(digest, 0, 12);
		}
		catch (NoSuchAlgorithmException e) {
			throw new IllegalStateException(e);
		}
	}

	public static Result grade(List<String> checkIds, RawRun raw, String nonce, SourceAssembler.Assembled assembled,
			int memoryMb) {
		if (!raw.compile().ok()) {
			String output = raw.compile().timedOut() ? "javac timed out" : raw.compile().output();
			return new Result(false, diagnostics(output, assembled), cut(mapLocations(output, assembled), SHOWN_COMPILE_OUTPUT),
					List.of(), false);
		}
		List<CheckOutcome> outcomes = new ArrayList<>();
		for (int i = 0; i < checkIds.size(); i++) {
			String id = checkIds.get(i);
			RawRun.Test test = i < raw.tests().size() ? raw.tests().get(i) : null;
			outcomes.add(test == null ? new CheckOutcome(id, false, "Not run", "", 0) : outcome(id, test, nonce, memoryMb));
		}
		boolean fixed = !outcomes.isEmpty() && outcomes.stream().allMatch(CheckOutcome::passed);
		return new Result(true, List.of(), "", outcomes, fixed);
	}

	static CheckOutcome outcome(String id, RawRun.Test test, String nonce, int memoryMb) {
		String stdout = test.stdout() == null ? "" : test.stdout();
		String stderr = test.stderr() == null ? "" : test.stderr();
		Boolean verdict = null;
		String detail = null;
		StringBuilder output = new StringBuilder();
		for (String line : stdout.split("\n", -1)) {
			Matcher m = VERDICT.matcher(line.stripTrailing());
			if (m.matches()) {
				boolean pass = "PASS".equals(m.group(2));
				if (verdict == null && m.group(1).equals(id) && m.group(3).equals(token(nonce, id, pass))) {
					verdict = pass;
					detail = m.group(4) == null ? "" : m.group(4);
				}
				// A line that looks like a verdict but is not the harness' own is dropped, not shown.
				continue;
			}
			if (!line.isEmpty() || !output.isEmpty()) {
				output.append(line).append('\n');
			}
		}
		if (!stderr.isBlank()) {
			output.append(stderr);
		}
		String shown = cut(output.toString().strip(), SHOWN_OUTPUT);
		if (verdict != null) {
			return new CheckOutcome(id, verdict, detail, shown, test.timeMs());
		}
		return new CheckOutcome(id, false, failure(test, stderr, memoryMb), shown, test.timeMs());
	}

	static String failure(RawRun.Test test, String stderr, int memoryMb) {
		if (test.timedOut()) {
			return "Timed out after " + test.timeMs() + " ms: the service hung (deadlock? a thread waiting forever?)";
		}
		if (stderr.contains("java.lang.OutOfMemoryError") || test.exit() == 137) {
			return "OutOfMemoryError: the JVM ran out of memory (-Xmx" + memoryMb + "m)";
		}
		if (test.outputExceeded()) {
			return "Output limit exceeded: too much printed to stdout";
		}
		String first = stderr.lines().filter(l -> !l.isBlank()).findFirst().orElse("");
		return "Crashed (exit " + test.exit() + ")" + (first.isEmpty() ? "" : ": " + cut(first.strip(), 300));
	}

	static List<Diagnostic> diagnostics(String compileOutput, SourceAssembler.Assembled assembled) {
		List<Diagnostic> list = new ArrayList<>();
		if (compileOutput == null) {
			return list;
		}
		for (String line : compileOutput.split("\n")) {
			Matcher m = DIAGNOSTIC.matcher(line);
			if (m.matches() && list.size() < 30) {
				SourceAssembler.Origin origin = assembled.origin(Integer.parseInt(m.group(1))).orElse(null);
				boolean hidden = origin == null || origin.hidden();
				list.add(new Diagnostic(hidden ? HIDDEN_PATH : origin.path(), hidden ? 0 : origin.line(), m.group(2),
						m.group(3).strip()));
			}
		}
		return list;
	}

	/**
	 * {@code Main.java:123:} → {@code src/.../OrderService.java:45:}. javac echoes the offending line under each
	 * diagnostic: for the hidden harness that echo (and its caret line) is dropped, so its code never shows.
	 */
	static String mapLocations(String compileOutput, SourceAssembler.Assembled assembled) {
		if (compileOutput == null) {
			return "";
		}
		StringBuilder out = new StringBuilder();
		int skip = 0;
		for (String line : compileOutput.split("\n", -1)) {
			if (skip > 0) {
				skip--;
				continue;
			}
			Matcher m = LOCATION.matcher(line);
			if (m.find() && m.start() == 0) {
				SourceAssembler.Origin origin = assembled.origin(Integer.parseInt(m.group(1))).orElse(null);
				if (origin == null || origin.hidden()) {
					out.append(HIDDEN_PATH).append(':').append(line.substring(m.end())).append('\n');
					skip = 2;
					continue;
				}
				out.append(origin.path()).append(':').append(origin.line()).append(':').append(line.substring(m.end())).append('\n');
				continue;
			}
			out.append(line).append('\n');
		}
		return out.toString().stripTrailing();
	}

	static String cut(String text, int max) {
		if (text == null) {
			return "";
		}
		return text.length() <= max ? text : text.substring(0, max) + "\n… (" + (text.length() - max) + " more characters)";
	}

}
