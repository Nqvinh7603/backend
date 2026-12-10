package com.vinhnq.api.incidentlab;

import com.vinhnq.api.coderun.domain.RawRun;
import com.vinhnq.api.incidentlab.domain.SourceAssembler;
import com.vinhnq.api.incidentlab.domain.VerifyGrader;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import javax.tools.ToolProvider;

/**
 * Runs a lab's verification locally the way the sandbox does (same assembly, same JVM flags, one JVM per check,
 * stdin "<check>\n<nonce>\n", same grading), for IncidentLabContentTest and for lab authors:
 *
 * <pre>
 *   apps/api/scripts/incident-lab-check.sh &lt;slug&gt; [starter|solution|fake-name]
 * </pre>
 * Pure java.base + java.compiler, so the script compiles it with plain javac (no Maven, no Spring).
 */
public final class LabCheck {

	private LabCheck() {
	}

	public record LabFile(String path, boolean editable) {
	}

	public record Spec(Path labDir, List<LabFile> files, List<String> checks, int memoryMb, int timeLimitMs) {
	}

	/**
	 * @param overrides editable path → content (empty = the starter as shipped)
	 */
	public static VerifyGrader.Result run(Spec spec, Map<String, String> overrides) throws IOException, InterruptedException {
		List<SourceAssembler.Unit> units = new ArrayList<>();
		for (LabFile file : spec.files()) {
			String content = overrides.containsKey(file.path()) ? overrides.get(file.path())
					: Files.readString(spec.labDir().resolve("code").resolve(file.path()));
			units.add(new SourceAssembler.Unit(file.path(), content, false, false));
		}
		units.add(new SourceAssembler.Unit("harness/Main.java",
				Files.readString(spec.labDir().resolve("harness/Main.java")), true, true));
		SourceAssembler.Assembled assembled = SourceAssembler.assemble(units);

		Path dir = Files.createTempDirectory("incident-lab-");
		Path source = dir.resolve("Main.java");
		Files.writeString(source, assembled.source());
		ByteArrayOutputStream compileOut = new ByteArrayOutputStream();
		int rc = ToolProvider.getSystemJavaCompiler()
			.run(null, compileOut, compileOut, "-proc:none", "-implicit:none", "-encoding", "UTF-8", "-Xdiags:compact",
					"-g:none", "-d", dir.toString(), source.toString());
		String compileText = compileOut.toString(StandardCharsets.UTF_8).replace(source.toString(), "Main.java");
		RawRun.Compile compile = new RawRun.Compile(rc == 0, 0, false, compileText);
		String nonce = HexFormat.of().formatHex(java.security.SecureRandom.getSeed(16));
		List<RawRun.Test> tests = new ArrayList<>();
		if (rc == 0) {
			for (String check : spec.checks()) {
				tests.add(runOne(dir, spec, VerifyGrader.input(check, nonce)));
			}
		}
		return VerifyGrader.grade(spec.checks(), new RawRun(compile, tests), nonce, assembled, spec.memoryMb());
	}

	/**
	 * The sandbox runs each check alone on its own CPU; CI runs the whole suite (and sometimes a second runner) on two
	 * shared vCPUs, so a starter that finishes in a few hundred ms there can miss its limit here. The test allows a
	 * multiple of the lab's limit; a check that really hangs (deadlock labs) still times out, only later.
	 */
	static final int TIME_SCALE = Integer.getInteger("labcheck.timeScale", 3);

	/** Same JVM flags as apps/sandbox/src/Worker.java, plus one CPU like the sandbox container. */
	static RawRun.Test runOne(Path dir, Spec spec, String input) throws IOException, InterruptedException {
		String java = Paths.get(System.getProperty("java.home"), "bin", "java").toString();
		Process p = new ProcessBuilder(java, "-Xmx" + spec.memoryMb() + "m", "-Xms8m", "-Xss4m", "-XX:MaxMetaspaceSize=48m",
				"-XX:MaxDirectMemorySize=8m", "-XX:+UseSerialGC", "-XX:TieredStopAtLevel=1", "-XX:CICompilerCount=1",
				"-XX:ActiveProcessorCount=1", "-XX:-UsePerfData", "-Xshare:auto", "-Xlog:disable", "-Dfile.encoding=UTF-8",
				"-Dstdout.encoding=UTF-8", "-cp", dir.toString(), "Main")
			.start();
		long start = System.nanoTime();
		CompletableFuture<byte[]> stdout = drain(p.getInputStream());
		CompletableFuture<byte[]> stderr = drain(p.getErrorStream());
		try (OutputStream in = p.getOutputStream()) {
			in.write(input.getBytes(StandardCharsets.UTF_8));
		}
		boolean done = p.waitFor((long) spec.timeLimitMs() * TIME_SCALE, TimeUnit.MILLISECONDS);
		if (!done) {
			p.destroyForcibly().waitFor();
		}
		long ms = TimeUnit.NANOSECONDS.toMillis(System.nanoTime() - start);
		return new RawRun.Test(done ? p.exitValue() : 137, ms, 0, !done, false,
				new String(stdout.join(), StandardCharsets.UTF_8), new String(stderr.join(), StandardCharsets.UTF_8));
	}

	private static CompletableFuture<byte[]> drain(InputStream stream) {
		return CompletableFuture.supplyAsync(() -> {
			try (stream) {
				return stream.readAllBytes();
			}
			catch (IOException e) {
				// the pipe closes under us when a timed-out process is killed: whatever was read is lost, report no output
				return new byte[0];
			}
		});
	}

	/**
	 * {@code java LabCheck <labDir> <variant> <memoryMb> <timeLimitMs> <check,check> <path:editable;...>} where variant
	 * is {@code starter}, {@code solution} or the name of a directory under {@code <fakesDir>/<slug>/} (fake fixes that
	 * must fail). Exit 0 when the variant behaves as expected (starter and fakes fail, solution passes).
	 */
	public static void main(String[] args) throws Exception {
		Path labDir = Paths.get(args[0]);
		String variant = args[1];
		List<LabFile> files = new ArrayList<>();
		for (String f : args[5].split(";")) {
			String[] parts = f.split(":");
			files.add(new LabFile(parts[0], Boolean.parseBoolean(parts[1])));
		}
		Spec spec = new Spec(labDir, files, Arrays.asList(args[4].split(",")), Integer.parseInt(args[2]),
				Integer.parseInt(args[3]));
		Path overrideDir = switch (variant) {
			case "starter" -> null;
			case "solution" -> labDir.resolve("solution");
			default -> Paths.get(args[6]).resolve(labDir.getFileName().toString()).resolve(variant);
		};
		VerifyGrader.Result result = run(spec, overrides(spec, overrideDir));
		print(result);
		boolean expectPass = "solution".equals(variant);
		boolean ok = expectPass == result.fixed() && result.compiled();
		System.out.println(ok ? "OK: " + variant + (expectPass ? " passes" : " fails") + " as it should"
				: "UNEXPECTED: " + variant + (result.fixed() ? " passes" : " fails"));
		System.exit(ok ? 0 : 1);
	}

	public static Map<String, String> overrides(Spec spec, Path dir) throws IOException {
		Map<String, String> overrides = new java.util.LinkedHashMap<>();
		if (dir == null) {
			return overrides;
		}
		for (LabFile file : spec.files()) {
			Path p = dir.resolve(file.path());
			if (Files.exists(p)) {
				if (!file.editable()) {
					throw new IllegalStateException(file.path() + " is read-only but overridden in " + dir);
				}
				overrides.put(file.path(), Files.readString(p));
			}
		}
		if (overrides.isEmpty()) {
			throw new IllegalStateException("no override file found in " + dir);
		}
		return overrides;
	}

	public static void print(VerifyGrader.Result result) {
		if (!result.compiled()) {
			System.out.println("COMPILE ERROR\n" + result.compileOutput());
			return;
		}
		for (VerifyGrader.CheckOutcome c : result.checks()) {
			System.out.printf("  %-4s %-12s %5d ms  %s%n", c.passed() ? "PASS" : "FAIL", c.id(), c.timeMs(), c.detail());
			if (!c.output().isBlank()) {
				System.out.println("       output: " + c.output().replace("\n", "\n               "));
			}
		}
	}

}
