package com.vinhnq.runner;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.StringReader;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.nio.file.Path;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Properties;

/**
 * One AWS lab sandbox ({@code apps/aws-sandbox}: aws-emulator + AWS CLI + Terraform, no network), reached through its
 * tmpfs directory with the same protocol as {@link Slot}: the container boots an emulator, writes {@code ready}, runs
 * one job and exits; Docker restarts it, so every job gets a fresh emulator (empty state, new keys).
 * <pre>
 *   runner   → job/      job.properties (id, mode cli|terraform, timeoutMs, probes, outputBytes), main.sh|main.tf,
 *                        p1.sh … pN.sh (the API's read-only probe commands)
 *   sandbox  → result/   result.properties, script.out, p1.out … pN.out
 * </pre>
 * The result is stored in the same shape as a Java run ({@link RawResult}): {@code compile} = emulator boot,
 * {@code tests[0]} = the learner's script, {@code tests[1..N]} = the probes. The API grades the probes' output.
 */
public final class AwsSlot {

	/** Per-probe limit in the sandbox (worker.sh PROBE_TIMEOUT_S) plus its kill grace. */
	static final Duration PROBE_BUDGET = Duration.ofSeconds(28);

	static final Duration SLACK = Duration.ofSeconds(30);

	private final Slot boots;

	public AwsSlot(Path dir) {
		this.boots = new Slot(dir);
	}

	public Path dir() {
		return boots.dir();
	}

	public String freshBoot() {
		return boots.freshBoot();
	}

	static Duration budget(Job job) {
		return Duration.ofMillis(job.timeMs()).plus(PROBE_BUDGET.multipliedBy(job.inputs().size())).plus(SLACK);
	}

	public RawResult run(Job job, String boot) throws Slot.SandboxException {
		boots.burn(boot);
		Duration budget = budget(job);
		long deadline = System.nanoTime() + budget.toNanos();
		Path dir = boots.dir();
		Path jobDir = dir.resolve("job");
		Path resultDir = dir.resolve("result");
		boolean terraform = Job.AWS_TF.equals(job.kind());
		try {
			Slot.deleteTree(resultDir);
			Slot.deleteTree(jobDir);
			Path tmp = dir.resolve("job.tmp");
			Slot.deleteTree(tmp);
			Files.createDirectory(tmp);
			Slot.setMode(tmp, "rwxrwx---");
			Slot.write(tmp.resolve(terraform ? "main.tf" : "main.sh"), job.source().getBytes(StandardCharsets.UTF_8));
			for (int i = 0; i < job.inputs().size(); i++) {
				Slot.write(tmp.resolve("p" + (i + 1) + ".sh"), job.inputs().get(i).getBytes(StandardCharsets.UTF_8));
			}
			Properties props = new Properties();
			props.setProperty("id", job.id().toString());
			props.setProperty("mode", terraform ? "terraform" : "cli");
			props.setProperty("timeoutMs", String.valueOf(job.timeMs()));
			props.setProperty("probes", String.valueOf(job.inputs().size()));
			props.setProperty("outputBytes", String.valueOf(job.outputBytes()));
			ByteArrayOutputStream bytes = new ByteArrayOutputStream();
			props.store(bytes, null);
			Slot.write(tmp.resolve("job.properties"), bytes.toByteArray());
			Slot.move(tmp, jobDir);
		}
		catch (IOException | UncheckedIOException e) {
			throw new Slot.SandboxException("could not hand the job to the AWS sandbox: " + e.getMessage());
		}
		try {
			Path done = resultDir.resolve("result.properties");
			while (!Files.isRegularFile(done, LinkOption.NOFOLLOW_LINKS)) {
				if (System.nanoTime() > deadline) {
					throw new Slot.SandboxException("AWS sandbox did not answer within " + budget.toSeconds() + " s");
				}
				String now = boots.currentBoot();
				if (now != null && !now.equals(boot)) {
					throw new Slot.SandboxException("AWS sandbox restarted during the job (killed: memory or crash)");
				}
				Thread.sleep(50);
			}
			return read(job, boot, resultDir);
		}
		catch (InterruptedException e) {
			Thread.currentThread().interrupt();
			throw new Slot.SandboxException("runner stopping");
		}
		finally {
			try {
				Slot.deleteTree(jobDir);
				Slot.deleteTree(resultDir);
			}
			catch (IOException ignored) {
			}
		}
	}

	static RawResult read(Job job, String boot, Path resultDir) throws Slot.SandboxException {
		try {
			Properties props = new Properties();
			props.load(new StringReader(Slot.text(resultDir.resolve("result.properties"), 64 * 1024)));
			if (!job.id().toString().equals(props.getProperty("id")) || !boot.equals(props.getProperty("bootId"))) {
				throw new Slot.SandboxException("result does not belong to this job");
			}
			int ran = Integer.parseInt(props.getProperty("probes", "0"));
			if (ran < 0 || ran > job.inputs().size()) {
				throw new Slot.SandboxException("bad probe count in result");
			}
			RawResult.Compile boot0 = new RawResult.Compile(true, Long.parseLong(props.getProperty("bootMs", "0")), false,
					"");
			List<RawResult.Test> tests = new ArrayList<>();
			tests.add(new RawResult.Test(Integer.parseInt(props.getProperty("script.exit", "-1")),
					Long.parseLong(props.getProperty("script.timeMs", "0")), 0,
					Boolean.parseBoolean(props.getProperty("script.timedOut")),
					Boolean.parseBoolean(props.getProperty("script.outputExceeded")),
					Slot.text(resultDir.resolve("script.out"), Slot.MAX_FILE), ""));
			for (int i = 1; i <= ran; i++) {
				tests.add(new RawResult.Test(Integer.parseInt(props.getProperty("p" + i + ".exit", "-1")),
						Long.parseLong(props.getProperty("p" + i + ".timeMs", "0")), 0, false, false,
						Slot.text(resultDir.resolve("p" + i + ".out"), Slot.MAX_FILE),
						Slot.text(resultDir.resolve("p" + i + ".err"), 4096)));
			}
			return new RawResult(boot, boot0, tests);
		}
		catch (IOException | NumberFormatException e) {
			throw new Slot.SandboxException("unreadable result: " + e.getMessage());
		}
	}

}
