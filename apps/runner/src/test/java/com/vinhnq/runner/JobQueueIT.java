package com.vinhnq.runner;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.file.Path;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.Statement;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;

/** Several runners (hosts) share one Postgres queue: each job is claimed exactly once, only its owner finishes it. */
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class JobQueueIT {

	SandboxTopology db;

	long userId;

	@BeforeAll
	void start() throws Exception {
		db = new SandboxTopology();
		db.postgres.start();
		db.migrate();
		try (Connection c = db.connect(); Statement s = c.createStatement();
				ResultSet r = s.executeQuery("insert into app_user (google_sub, role_id) values ('queue-it', (select min(id) from role)) returning id")) {
			r.next();
			userId = r.getLong(1);
		}
	}

	@AfterAll
	void stop() {
		db.postgres.stop();
		db.network.close();
	}

	RunnerConfig config(String id) {
		return new RunnerConfig(db.postgres.getJdbcUrl(), db.postgres.getUsername(), db.postgres.getPassword(), id,
				List.of(Path.of("/tmp/x")), Duration.ofSeconds(1), Duration.ofSeconds(10), Duration.ofSeconds(20));
	}

	UUID enqueue(int tests) throws Exception {
		UUID id = UUID.randomUUID();
		try (Connection c = db.connect(); PreparedStatement insert = c.prepareStatement("""
				insert into code_job (id, user_id, exercise, mode, source, inputs, time_ms, memory_mb, output_bytes)
				values (?, ?, 'q', 'RUN', 'class Main {}', ?, 2000, 64, 1024)
				""")) {
			insert.setObject(1, id);
			insert.setLong(2, userId);
			insert.setArray(3, c.createArrayOf("text", java.util.Collections.nCopies(tests, "in").toArray()));
			insert.executeUpdate();
		}
		return id;
	}

	@Test
	void concurrent_runners_never_claim_the_same_job() throws Exception {
		List<UUID> jobs = new ArrayList<>();
		for (int i = 0; i < 40; i++) {
			jobs.add(enqueue(1));
		}
		Map<UUID, String> owners = new ConcurrentHashMap<>();
		Set<UUID> duplicates = ConcurrentHashMap.newKeySet();
		ExecutorService pool = Executors.newFixedThreadPool(4);
		List<Future<?>> futures = new ArrayList<>();
		for (int r = 0; r < 4; r++) {
			String runner = "host-" + r;
			futures.add(pool.submit(() -> {
				try (JobQueue queue = new JobQueue(config(runner))) {
					Optional<Job> job;
					while ((job = queue.claim()).isPresent()) {
						if (owners.putIfAbsent(job.get().id(), runner) != null) {
							duplicates.add(job.get().id());
						}
					}
				}
				return null;
			}));
		}
		for (Future<?> f : futures) {
			f.get();
		}
		pool.shutdown();
		assertThat(duplicates).isEmpty();
		assertThat(owners.keySet()).containsAll(jobs);
		assertThat(Set.copyOf(owners.values())).hasSizeGreaterThan(1);
	}

	@Test
	void only_the_owner_finishes_a_job_once_and_the_lease_covers_the_worst_case() throws Exception {
		// Drain whatever other tests left queued.
		try (JobQueue drain = new JobQueue(config("drain"))) {
			while (drain.claim().isPresent()) {
			}
		}
		UUID id = enqueue(5);
		try (JobQueue a = new JobQueue(config("a")); JobQueue b = new JobQueue(config("b"))) {
			Job job = a.claim().orElseThrow();
			assertThat(job.id()).isEqualTo(id);
			assertThat(job.inputs()).hasSize(5);
			assertThat(b.complete(id, "{}")).isFalse();
			assertThat(a.complete(id, "{\"ok\":true}")).isTrue();
			assertThat(a.complete(id, "{}")).isFalse();
			assertThat(a.fail(id, "late")).isFalse();
		}
		try (Connection c = db.connect(); PreparedStatement q = c.prepareStatement(
				"select status, result->>'ok', extract(epoch from (claimed_at - created_at)) >= 0 from code_job where id = ?")) {
			q.setObject(1, id);
			try (ResultSet r = q.executeQuery()) {
				r.next();
				assertThat(r.getString(1)).isEqualTo("DONE");
				assertThat(r.getString(2)).isEqualTo("true");
			}
		}
		UUID leased = enqueue(5);
		try (JobQueue a = new JobQueue(config("a"))) {
			a.claim().orElseThrow();
		}
		try (Connection c = db.connect(); PreparedStatement q = c.prepareStatement(
				"select extract(epoch from lease_until - claimed_at) from code_job where id = ?")) {
			q.setObject(1, leased);
			try (ResultSet r = q.executeQuery()) {
				r.next();
				// 20 s javac + 5 × (2 s + 3 s) + 30 s slack
				assertThat(r.getDouble(1)).isEqualTo(75.0);
			}
		}
	}

	/** runner-role.sql (documented for a second runner host) grants exactly enough, and nothing about users. */
	@Test
	void the_least_privilege_role_can_claim_finish_and_heartbeat_but_not_read_users_or_insert_jobs() throws Exception {
		try (Connection c = db.connect(); Statement s = c.createStatement()) {
			// Applied twice: the deploy runs it on every release.
			s.execute(java.nio.file.Files.readString(Path.of("runner-role.sql")));
			s.execute(java.nio.file.Files.readString(Path.of("runner-role.sql")));
			s.execute("alter role sob_runner login password 'runner-pw'");
		}
		try (JobQueue drain = new JobQueue(config("drain2"))) {
			while (drain.claim().isPresent()) {
			}
		}
		UUID id = enqueue(2);
		RunnerConfig limited = new RunnerConfig(db.postgres.getJdbcUrl(), "sob_runner", "runner-pw", "limited",
				List.of(Path.of("/tmp/x")), Duration.ofSeconds(1), Duration.ofSeconds(10), Duration.ofSeconds(20));
		try (JobQueue queue = new JobQueue(limited)) {
			assertThat(queue.claim().orElseThrow().id()).isEqualTo(id);
			assertThat(queue.complete(id, "{\"ok\":true}")).isTrue();
			queue.heartbeat(2, 0, "1");
			queue.deregister();
			for (String forbidden : List.of("select email from app_user", "select data from user_progress",
					"select graded from code_job", "select user_id from code_job",
					"insert into code_job (id, user_id, exercise, mode, source, inputs, time_ms, memory_mb, output_bytes) values (gen_random_uuid(), 1, 'x', 'RUN', 'x', '{}', 1, 1, 1)",
					"delete from code_job")) {
				try (Statement s = queue.connection().createStatement()) {
					org.assertj.core.api.Assertions.assertThatThrownBy(() -> s.execute(forbidden))
						.as(forbidden)
						.hasMessageContaining("permission denied");
				}
			}
		}
	}

	UUID enqueueAws(String kind, int probes) throws Exception {
		UUID id = UUID.randomUUID();
		try (Connection c = db.connect(); PreparedStatement insert = c.prepareStatement("""
				insert into code_job (id, user_id, exercise, mode, source, inputs, time_ms, memory_mb, output_bytes, kind)
				values (?, ?, 'aws:s3-versioning', 'SUBMIT', 'aws s3api list-buckets', ?, 120000, 384, 65536, ?)
				""")) {
			insert.setObject(1, id);
			insert.setLong(2, userId);
			insert.setArray(3, c.createArrayOf("text", java.util.Collections.nCopies(probes, "aws sts get-caller-identity").toArray()));
			insert.setString(4, kind);
			insert.executeUpdate();
		}
		return id;
	}

	/** Two pools on one queue: a Java slot never takes an AWS lab job, an AWS slot never takes a Java one. */
	@Test
	void java_and_aws_slots_only_claim_their_own_kind_and_the_aws_lease_covers_script_and_probes() throws Exception {
		try (JobQueue drain = new JobQueue(config("drain3"))) {
			while (drain.claim().isPresent()) {
			}
			while (drain.claim(JobQueue.AWS_KINDS).isPresent()) {
			}
		}
		UUID aws = enqueueAws(Job.AWS_CLI, 3);
		UUID java = enqueue(1);
		UUID tf = enqueueAws(Job.AWS_TF, 2);
		try (JobQueue queue = new JobQueue(config("pools"))) {
			Job first = queue.claim().orElseThrow();
			assertThat(first.id()).isEqualTo(java);
			assertThat(first.kind()).isEqualTo(Job.JAVA);
			assertThat(queue.claim()).isEmpty();
			Job cli = queue.claim(JobQueue.AWS_KINDS).orElseThrow();
			assertThat(cli.id()).isEqualTo(aws);
			assertThat(cli.kind()).isEqualTo(Job.AWS_CLI);
			assertThat(cli.inputs()).hasSize(3);
			assertThat(queue.claim(JobQueue.AWS_KINDS).orElseThrow().kind()).isEqualTo(Job.AWS_TF);
			assertThat(queue.claim(JobQueue.AWS_KINDS)).isEmpty();
		}
		try (Connection c = db.connect(); PreparedStatement q = c.prepareStatement(
				"select extract(epoch from lease_until - claimed_at) from code_job where id = ?")) {
			q.setObject(1, aws);
			try (ResultSet r = q.executeQuery()) {
				r.next();
				// 120 s script + 3 probes × 28 s + 60 s slack
				assertThat(r.getDouble(1)).isEqualTo(264.0);
			}
		}
		assertThat(tf).isNotNull();
		try (JobQueue q = new JobQueue(config("hb-aws"))) {
			q.heartbeat(1, 0, 2, 1, "2");
			try (Connection c = db.connect(); Statement s = c.createStatement();
					ResultSet r = s.executeQuery("select slots, aws_slots, aws_busy from code_runner where id = 'hb-aws'")) {
				assertThat(r.next()).isTrue();
				assertThat(r.getInt(1)).isEqualTo(1);
				assertThat(r.getInt(2)).isEqualTo(2);
				assertThat(r.getInt(3)).isEqualTo(1);
			}
			q.deregister();
		}
	}

	@Test
	void heartbeat_registers_and_deregisters_a_runner() throws Exception {
		try (JobQueue q = new JobQueue(config("hb"))) {
			q.heartbeat(2, 1, "1");
			q.heartbeat(2, 0, "1");
			try (Connection c = db.connect(); Statement s = c.createStatement();
					ResultSet r = s.executeQuery("select slots, busy from code_runner where id = 'hb'")) {
				assertThat(r.next()).isTrue();
				assertThat(r.getInt(1)).isEqualTo(2);
				assertThat(r.getInt(2)).isZero();
			}
			q.deregister();
		}
	}

}
