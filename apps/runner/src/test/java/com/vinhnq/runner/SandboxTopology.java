package com.vinhnq.runner;

import com.github.dockerjava.api.DockerClient;
import com.github.dockerjava.api.model.Capability;
import com.github.dockerjava.api.model.HostConfig;
import com.github.dockerjava.api.model.Mount;
import com.github.dockerjava.api.model.MountType;
import com.github.dockerjava.api.model.RestartPolicy;
import com.github.dockerjava.api.model.TmpfsOptions;
import com.github.dockerjava.api.model.VolumeOptions;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.sql.Statement;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Stream;
import org.testcontainers.DockerClientFactory;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.containers.Network;
import org.testcontainers.containers.wait.strategy.Wait;
import org.testcontainers.images.builder.ImageFromDockerfile;
import org.testcontainers.postgresql.PostgreSQLContainer;

/**
 * The production topology in miniature, with the same hardening as infra/compose.yml: Postgres (schema from the
 * API's Flyway scripts), the runner image built from the packaged jar, and sandbox containers built from
 * apps/sandbox, each reached only through its own tmpfs volume.
 */
final class SandboxTopology implements AutoCloseable {

	static final Path API_MIGRATIONS = Path.of("../api/src/main/resources/db/migration");

	final Network network = Network.newNetwork();

	// Durability off (tmpfs data dir, no fsync): the CI disk is slow and a test database never needs to survive a crash.
	final PostgreSQLContainer postgres = new PostgreSQLContainer("postgres:16-alpine").withNetwork(network)
		.withNetworkAliases("db")
		.withTmpFs(java.util.Map.of("/var/lib/postgresql/data", "rw,size=256m"))
		.withCommand("postgres", "-c", "fsync=off", "-c", "synchronous_commit=off", "-c", "full_page_writes=off");

	final List<GenericContainer<?>> sandboxes = new ArrayList<>();

	final List<String> volumes = new ArrayList<>();

	GenericContainer<?> runner;

	final String suffix = UUID.randomUUID().toString().substring(0, 8);

	SandboxTopology start(int slots) throws Exception {
		postgres.start();
		migrate();
		DockerClient docker = DockerClientFactory.instance().client();
		ImageFromDockerfile sandboxImage = new ImageFromDockerfile("sob-sandbox-it", false)
			.withFileFromPath(".", Path.of("../sandbox"));
		List<Mount> runnerMounts = new ArrayList<>();
		for (int i = 1; i <= slots; i++) {
			String volume = "sob-it-" + suffix + "-io" + i;
			docker.createVolumeCmd()
				.withName(volume)
				.withDriver("local")
				.withDriverOpts(Map.of("type", "tmpfs", "device", "tmpfs", "o", "size=4m,uid=0,gid=1500,mode=2770"))
				.exec();
			volumes.add(volume);
			runnerMounts.add(volumeMount(volume, "/sandbox/" + i));
			int uid = 61000 + i;
			GenericContainer<?> sandbox = new GenericContainer<>(sandboxImage)
				.withEnv("JOB_UID", String.valueOf(uid))
				.withEnv("MIN_LIFETIME_MS", "10000")
				.withCreateContainerCmdModifier(cmd -> cmd.withUser("0:1500").withHostConfig(sandboxHostConfig(cmd.getHostConfig(), volume, uid)))
				.waitingFor(Wait.forLogMessage(".*sandbox-worker ready.*", 1).withStartupTimeout(Duration.ofMinutes(3)));
			sandbox.start();
			sandboxes.add(sandbox);
		}
		String slotDirs = String.join(",", Stream.iterate(1, i -> i + 1).limit(slots).map(i -> "/sandbox/" + i).toList());
		ImageFromDockerfile runnerImage = new ImageFromDockerfile("sob-runner-it", true)
			.withFileFromPath("Dockerfile", Path.of("Dockerfile.ci"))
			.withFileFromPath("runner.jar", Path.of("target/runner.jar"))
			.withFileFromPath("lib", Path.of("target/lib"));
		runner = new GenericContainer<>(runnerImage).withNetwork(network)
			.withEnv("DB_URL", "jdbc:postgresql://db:5432/" + postgres.getDatabaseName())
			.withEnv("DB_USER", postgres.getUsername())
			.withEnv("DB_PASSWORD", postgres.getPassword())
			.withEnv("RUNNER_ID", "it-runner")
			.withEnv("SLOT_DIRS", slotDirs)
			.withCreateContainerCmdModifier(cmd -> {
				HostConfig host = cmd.getHostConfig();
				host.withReadonlyRootfs(true)
					.withCapDrop(Capability.values())
					.withSecurityOpts(List.of("no-new-privileges:true"))
					.withPidsLimit(64L)
					.withMemory(160L << 20)
					.withMounts(runnerMounts);
			})
			.waitingFor(Wait.forLogMessage(".*runner it-runner.*", 1));
		runner.start();
		return this;
	}

	/** Same flags as the sandbox services in infra/compose.yml. */
	static HostConfig sandboxHostConfig(HostConfig host, String volume, int uid) {
		String noexec = ",noexec,nosuid,nodev";
		return host.withNetworkMode("none")
			.withReadonlyRootfs(true)
			.withCapDrop(Capability.values())
			.withCapAdd(Capability.SETUID, Capability.SETGID, Capability.KILL)
			.withSecurityOpts(List.of("no-new-privileges:true"))
			.withPidsLimit(160L)
			.withMemory(320L << 20)
			.withMemorySwap(320L << 20)
			.withNanoCPUs(1_000_000_000L)
			.withShmSize(1L << 20)
			.withIpcMode("private")
			.withRestartPolicy(RestartPolicy.alwaysRestart())
			.withTmpFs(Map.of("/work", "size=8m,mode=0755" + noexec, "/scratch",
					"size=16m,uid=" + uid + ",gid=" + uid + ",mode=0700" + noexec, "/tmp", "size=2m,mode=1777" + noexec))
			.withMounts(List.of(volumeMount(volume, "/io")));
	}

	static Mount volumeMount(String volume, String target) {
		return new Mount().withType(MountType.VOLUME)
			.withSource(volume)
			.withTarget(target)
			.withVolumeOptions(new VolumeOptions().withNoCopy(true));
	}

	Connection connect() throws SQLException {
		return DriverManager.getConnection(postgres.getJdbcUrl(), postgres.getUsername(), postgres.getPassword());
	}

	/** The API's Flyway scripts, in version order, so the runner is tested against the real schema. */
	void migrate() throws IOException, SQLException {
		List<Path> scripts;
		try (Stream<Path> files = Files.list(API_MIGRATIONS)) {
			scripts = files.filter(p -> p.getFileName().toString().matches("V\\d+__.*\\.sql"))
				.sorted(Comparator.comparingInt(p -> Integer.parseInt(p.getFileName().toString().replaceAll("^V(\\d+)__.*", "$1"))))
				.toList();
		}
		try (Connection connection = connect(); Statement statement = connection.createStatement()) {
			for (Path script : scripts) {
				statement.execute(Files.readString(script));
			}
		}
	}

	@Override
	public void close() {
		if (runner != null) {
			runner.stop();
		}
		sandboxes.forEach(GenericContainer::stop);
		DockerClient docker = DockerClientFactory.instance().client();
		for (String volume : volumes) {
			try {
				docker.removeVolumeCmd(volume).exec();
			}
			catch (RuntimeException ignored) {
			}
		}
		postgres.stop();
		network.close();
	}

}
