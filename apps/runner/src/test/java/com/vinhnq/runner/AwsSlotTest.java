package com.vinhnq.runner;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.List;
import java.util.Properties;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

/**
 * The runner's side of the AWS sandbox protocol, against a fake sandbox thread that plays apps/aws-sandbox/worker.sh on
 * a temp directory (no Docker, no emulator): job files out, result in, raw result shaped like a Java run.
 */
class AwsSlotTest {

	@TempDir
	Path dir;

	static void writeAtomically(Path target, String content) throws IOException {
		Path tmp = target.resolveSibling(target.getFileName() + ".tmp");
		Files.writeString(tmp, content, StandardCharsets.UTF_8);
		Files.move(tmp, target, java.nio.file.StandardCopyOption.ATOMIC_MOVE);
	}

	/** Boots (ready), waits for job/, records what it got, answers with a result like worker.sh does. */
	Thread fakeSandbox(String boot, AtomicReference<Properties> seenJob, AtomicReference<String> seenScript,
			AtomicReference<String> seenProbe, String resultProperties) throws IOException {
		writeAtomically(dir.resolve("ready"), "bootId=" + boot + "\nbootMs=900\n");
		return Thread.ofPlatform().start(() -> {
			try {
				Path job = dir.resolve("job");
				while (!Files.isRegularFile(job.resolve("job.properties"))) {
					Thread.sleep(10);
				}
				Properties props = new Properties();
				try (var in = Files.newInputStream(job.resolve("job.properties"))) {
					props.load(in);
				}
				seenJob.set(props);
				String main = props.getProperty("mode").equals("terraform") ? "main.tf" : "main.sh";
				seenScript.set(Files.readString(job.resolve(main)));
				seenProbe.set(Files.readString(job.resolve("p1.sh")));
				Path result = dir.resolve("result.tmp");
				Files.createDirectories(result);
				Files.writeString(result.resolve("script.out"), "{\n  \"Location\": \"/sr-lab-assets\"\n}\n");
				Files.writeString(result.resolve("p1.out"), "{\"Status\":\"Enabled\"}");
				Files.writeString(result.resolve("p2.out"), "");
				Files.writeString(result.resolve("p2.err"), "An error occurred (NoSuchPublicAccessBlockConfiguration)");
				Files.writeString(result.resolve("result.properties"),
						resultProperties.replace("${id}", props.getProperty("id")).replace("${boot}", boot));
				Files.move(result, dir.resolve("result"), java.nio.file.StandardCopyOption.ATOMIC_MOVE);
			}
			catch (Exception e) {
				throw new IllegalStateException(e);
			}
		});
	}

	static final String RESULT = """
			id=${id}
			bootId=${boot}
			bootMs=900
			mode=cli
			script.exit=0
			script.timeMs=3187
			script.timedOut=false
			script.outputExceeded=false
			p1.exit=0
			p1.timeMs=1100
			p2.exit=254
			p2.timeMs=950
			probes=2
			""";

	@Test
	void givenAFreshAwsSandbox_whenACliJobRuns_thenItGetsTheScriptAndProbesAndTheResultComesBackAsARawRun()
			throws Exception {
		AwsSlot slot = new AwsSlot(dir);
		AtomicReference<Properties> job = new AtomicReference<>();
		AtomicReference<String> script = new AtomicReference<>();
		AtomicReference<String> probe = new AtomicReference<>();
		Thread sandbox = fakeSandbox("boot-1", job, script, probe, RESULT);
		String boot = slot.freshBoot();
		assertThat(boot).isEqualTo("boot-1");

		Job cli = new Job(UUID.randomUUID(), Job.AWS_CLI, "aws s3api create-bucket --bucket sr-lab-assets",
				List.of("aws s3api get-bucket-versioning --bucket sr-lab-assets", "aws s3api get-public-access-block"),
				120_000, 384, 65_536);
		RawResult raw = slot.run(cli, boot);
		sandbox.join();

		assertThat(job.get().getProperty("mode")).isEqualTo("cli");
		assertThat(job.get().getProperty("timeoutMs")).isEqualTo("120000");
		assertThat(job.get().getProperty("probes")).isEqualTo("2");
		assertThat(script.get()).isEqualTo(cli.source());
		assertThat(probe.get()).isEqualTo(cli.inputs().getFirst());
		assertThat(raw.compile().timeMs()).isEqualTo(900);
		assertThat(raw.tests()).hasSize(3);
		assertThat(raw.tests().get(0).exit()).isZero();
		assertThat(raw.tests().get(0).stdout()).contains("/sr-lab-assets");
		assertThat(raw.tests().get(1).stdout()).isEqualTo("{\"Status\":\"Enabled\"}");
		assertThat(raw.tests().get(2).exit()).isEqualTo(254);
		assertThat(raw.tests().get(2).stderr()).contains("NoSuchPublicAccessBlockConfiguration");
		assertThat(raw.toJson()).contains("\"bootId\":\"boot-1\"");
		// The job and result directories are cleaned up, the boot id is burnt.
		assertThat(dir.resolve("job")).doesNotExist();
		assertThat(dir.resolve("result")).doesNotExist();
		assertThat(slot.freshBoot()).isNull();
	}

	@Test
	void givenATerraformJob_whenHandedOver_thenTheSourceIsMainTfAndTheModeTerraform() throws Exception {
		AwsSlot slot = new AwsSlot(dir);
		AtomicReference<Properties> job = new AtomicReference<>();
		AtomicReference<String> script = new AtomicReference<>();
		AtomicReference<String> probe = new AtomicReference<>();
		Thread sandbox = fakeSandbox("boot-tf", job, script, probe, RESULT.replace("mode=cli", "mode=terraform"));
		Job tf = new Job(UUID.randomUUID(), Job.AWS_TF, "resource \"aws_s3_bucket\" \"b\" {}", List.of("probe", "probe2"),
				240_000, 640, 65_536);
		slot.run(tf, slot.freshBoot());
		sandbox.join();
		assertThat(job.get().getProperty("mode")).isEqualTo("terraform");
		assertThat(script.get()).isEqualTo(tf.source());
	}

	@Test
	void givenAResultFromAnotherJob_whenRead_thenItIsRejected() throws Exception {
		AwsSlot slot = new AwsSlot(dir);
		Thread sandbox = fakeSandbox("boot-x", new AtomicReference<>(), new AtomicReference<>(), new AtomicReference<>(),
				RESULT.replace("id=${id}", "id=" + UUID.randomUUID()));
		Job cli = new Job(UUID.randomUUID(), Job.AWS_CLI, "x", List.of("p", "q"), 120_000, 384, 65_536);
		assertThatThrownBy(() -> slot.run(cli, slot.freshBoot())).isInstanceOf(Slot.SandboxException.class)
			.hasMessageContaining("does not belong");
		sandbox.join();
	}

	@Test
	void givenTheSandboxRestartsMidJob_whenWaiting_thenTheJobFailsInsteadOfHanging() throws Exception {
		AwsSlot slot = new AwsSlot(dir);
		writeAtomically(dir.resolve("ready"), "bootId=boot-a\n");
		String boot = slot.freshBoot();
		Thread killer = Thread.ofPlatform().start(() -> {
			try {
				Thread.sleep(200);
				// Container OOM-killed and restarted by Docker: a new boot id, no result.
				writeAtomically(dir.resolve("ready"), "bootId=boot-b\n");
			}
			catch (Exception e) {
				throw new IllegalStateException(e);
			}
		});
		Job cli = new Job(UUID.randomUUID(), Job.AWS_CLI, "x", List.of("p"), 120_000, 384, 65_536);
		assertThatThrownBy(() -> slot.run(cli, boot)).isInstanceOf(Slot.SandboxException.class)
			.hasMessageContaining("restarted");
		killer.join();
		assertThat(slot.freshBoot()).isEqualTo("boot-b");
	}

	@Test
	void theBudgetCoversTheLearnerLimitEveryProbeAndSlack() {
		Job cli = new Job(UUID.randomUUID(), Job.AWS_CLI, "x", List.of("a", "b", "c"), 120_000, 384, 65_536);
		assertThat(AwsSlot.budget(cli)).isEqualTo(Duration.ofSeconds(120 + 3 * 28 + 30));
	}

	@Test
	void givenAwsSlotDirs_whenConfigured_thenAtMostAwsMaxSlots() {
		var env = new java.util.HashMap<String, String>(java.util.Map.of("DB_URL", "jdbc:postgresql://x/y", "DB_USER", "u",
				"DB_PASSWORD", "p", "AWS_SLOT_DIRS", "/aws/1, /aws/2"));
		assertThat(RunnerConfig.fromEnv(env).awsSlots()).containsExactly(Path.of("/aws/1"), Path.of("/aws/2"));
		env.put("AWS_SLOT_DIRS", "/aws/1,/aws/2,/aws/3");
		assertThatThrownBy(() -> RunnerConfig.fromEnv(env)).hasMessageContaining("AWS_MAX_SLOTS");
		env.remove("AWS_SLOT_DIRS");
		assertThat(RunnerConfig.fromEnv(env).awsSlots()).isEmpty();
	}

}
