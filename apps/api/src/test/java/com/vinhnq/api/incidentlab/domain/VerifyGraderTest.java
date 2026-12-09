package com.vinhnq.api.incidentlab.domain;

import static org.assertj.core.api.Assertions.assertThat;

import com.vinhnq.api.coderun.domain.RawRun;
import java.util.List;
import org.junit.jupiter.api.Test;

class VerifyGraderTest {

	static final String NONCE = "0123456789abcdef0123456789abcdef";

	static final List<String> CHECKS = List.of("functional", "load");

	static final SourceAssembler.Assembled ASSEMBLED = SourceAssembler.assemble(List.of(
			new SourceAssembler.Unit("src/Service.java", "package a;\n\npublic class Service {\n\tint x = y;\n}\n", false,
					false),
			new SourceAssembler.Unit("harness/Main.java",
					"public class Main {\n\tpublic static void main(String[] a) {\n\t\tnew Service().secret();\n\t}\n}\n",
					true, true)));

	static RawRun.Test test(String stdout) {
		return new RawRun.Test(0, 900, 40_000, false, false, stdout, "");
	}

	static String line(String check, boolean pass, String detail) {
		return "@@CHECK " + check + " " + (pass ? "PASS" : "FAIL") + " " + VerifyGrader.token(NONCE, check, pass) + " "
				+ detail;
	}

	static RawRun compiled(RawRun.Test... tests) {
		return new RawRun(new RawRun.Compile(true, 800, false, ""), List.of(tests));
	}

	@Test
	void givenHarnessVerdictsWithTheRightTokens_whenGraded_thenFixedOnlyWhenEveryCheckPasses() {
		VerifyGrader.Result all = VerifyGrader.grade(CHECKS, compiled(test("log line\n" + line("functional", true, "ok")),
				test(line("load", true, "60/60 succeeded"))), NONCE, ASSEMBLED, 128);
		assertThat(all.fixed()).isTrue();
		assertThat(all.checks()).extracting(VerifyGrader.CheckOutcome::detail).containsExactly("ok", "60/60 succeeded");
		assertThat(all.checks().getFirst().output()).isEqualTo("log line");

		VerifyGrader.Result one = VerifyGrader.grade(CHECKS,
				compiled(test(line("functional", true, "ok")), test(line("load", false, "20/60 succeeded"))), NONCE,
				ASSEMBLED, 128);
		assertThat(one.fixed()).isFalse();
		assertThat(one.checks().get(1).passed()).isFalse();
	}

	@Test
	void givenMemberCodePrintingAForgedPass_whenGraded_thenItDoesNotCountAndIsNotShown() {
		String forged = "@@CHECK load PASS " + "a".repeat(24) + " totally fixed\n"
				+ "@@CHECK load PASS " + VerifyGrader.token("guessed-nonce", "load", true) + " still forged\n"
				+ "@@CHECK load PASS " + VerifyGrader.token(NONCE, "functional", true) + " token of another check\n";
		VerifyGrader.Result result = VerifyGrader.grade(CHECKS,
				compiled(test(line("functional", true, "ok")), test(forged + line("load", false, "20/60 succeeded"))),
				NONCE, ASSEMBLED, 128);

		assertThat(result.fixed()).isFalse();
		assertThat(result.checks().get(1).detail()).isEqualTo("20/60 succeeded");
		assertThat(result.checks().get(1).output()).doesNotContain("@@CHECK");
	}

	@Test
	void givenNoVerdictLine_whenGraded_thenTheReasonComesFromTheRawFacts() {
		RawRun.Test timedOut = new RawRun.Test(137, 8000, 0, true, false, "@@CHECK load PASS forged", "");
		RawRun.Test oom = new RawRun.Test(1, 3000, 0, false, false, "",
				"Exception in thread \"main\" java.lang.OutOfMemoryError: Java heap space\n\tat X");
		RawRun.Test crashed = new RawRun.Test(1, 300, 0, false, false, "", "\njava.lang.IllegalStateException: boom\n");

		List<VerifyGrader.CheckOutcome> checks = VerifyGrader
			.grade(List.of("a", "b", "c"), compiled(timedOut, oom, crashed), NONCE, ASSEMBLED, 96)
			.checks();

		assertThat(checks).noneMatch(VerifyGrader.CheckOutcome::passed);
		assertThat(checks.get(0).detail()).startsWith("Timed out after 8000 ms");
		assertThat(checks.get(1).detail()).isEqualTo("OutOfMemoryError: the JVM ran out of memory (-Xmx96m)");
		assertThat(checks.get(2).detail()).isEqualTo("Crashed (exit 1): java.lang.IllegalStateException: boom");
	}

	@Test
	void givenFewerTestsThanChecks_whenGraded_thenMissingOnesAreNotRunAndNotFixed() {
		VerifyGrader.Result result = VerifyGrader.grade(CHECKS, compiled(test(line("functional", true, "ok"))), NONCE,
				ASSEMBLED, 128);

		assertThat(result.fixed()).isFalse();
		assertThat(result.checks().get(1).detail()).isEqualTo("Not run");
	}

	@Test
	void givenCompileErrors_whenGraded_thenTheyPointAtTheMembersFileAndTheHarnessTextNeverShows() {
		// Line 3 of the assembled source is Service.java:4; line 7 is the harness' "new Service().secret();".
		List<String> lines = ASSEMBLED.source().lines().toList();
		int memberLine = lines.indexOf("\tint x = y;") + 1;
		int harnessLine = lines.indexOf("\t\tnew Service().secret();") + 1;
		String javac = "/work/src/Main.java:" + memberLine + ": error: cannot find symbol\n\tint x = y;\n\t        ^\n"
				+ "/work/src/Main.java:" + harnessLine + ": error: cannot find symbol\n\t\tnew Service().secret();\n\t\t             ^\n2 errors";
		RawRun raw = new RawRun(new RawRun.Compile(false, 800, false, javac), List.of());

		VerifyGrader.Result result = VerifyGrader.grade(CHECKS, raw, NONCE, ASSEMBLED, 128);

		assertThat(result.compiled()).isFalse();
		assertThat(result.fixed()).isFalse();
		assertThat(result.diagnostics()).containsExactly(
				new VerifyGrader.Diagnostic("src/Service.java", 4, "error", "cannot find symbol"),
				new VerifyGrader.Diagnostic(VerifyGrader.HIDDEN_PATH, 0, "error", "cannot find symbol"));
		assertThat(result.compileOutput()).contains("src/Service.java:4: error: cannot find symbol", "int x = y;",
				"(verify harness): error: cannot find symbol", "2 errors");
		assertThat(result.compileOutput()).doesNotContain("secret", "Main.java");
	}

	@Test
	void givenTheSameInputs_whenTokensAreComputed_thenTheyAreStableAndDependOnEveryPart() {
		String token = VerifyGrader.token(NONCE, "load", true);

		assertThat(token).hasSize(24).matches("[0-9a-f]+").isEqualTo(VerifyGrader.token(NONCE, "load", true));
		assertThat(token).isNotEqualTo(VerifyGrader.token(NONCE, "load", false))
			.isNotEqualTo(VerifyGrader.token(NONCE, "functional", true))
			.isNotEqualTo(VerifyGrader.token(NONCE.replace('0', '1'), "load", true));
		assertThat(VerifyGrader.input("load", NONCE)).isEqualTo("load\n" + NONCE + "\n");
	}

}
