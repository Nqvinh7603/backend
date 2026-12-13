package com.vinhnq.runner;

import java.sql.Array;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.Arrays;
import java.util.List;
import java.util.Optional;
import java.util.Properties;
import java.util.UUID;

/**
 * The Postgres-backed queue (table code_job, written by the API). Any number of runners on any number of hosts
 * claim with {@code FOR UPDATE SKIP LOCKED}: a job goes to exactly one runner, nobody waits on another's lock.
 * A claim carries a lease; if a runner dies, the API's housekeeping fails the job when the lease runs out.
 * One instance per thread (one connection each); reconnects after errors.
 */
public final class JobQueue implements AutoCloseable {

	/**
	 * Worst case of a job. Java: javac + every test at its limit + slack for container start; mirrors the worker. AWS
	 * lab: the learner's wall-clock limit + every probe at its limit (25 s + kill grace) + slack. A slot only claims the
	 * kinds it can run ({@code kind = any(?)}): Java slots never pick an AWS job and AWS slots never pick a Java one.
	 */
	static final String CLAIM = """
			update code_job set status = 'RUNNING', runner_id = ?, claimed_at = now(),
			       lease_until = now() + case when kind = 'JAVA'
			           then make_interval(secs => ? / 1000.0 + cardinality(inputs) * (time_ms + 3000) / 1000.0 + 30)
			           else make_interval(secs => time_ms / 1000.0 + cardinality(inputs) * 28 + 60) end
			where id = (select id from code_job where status = 'QUEUED' and kind = any(?) order by created_at
			            for update skip locked limit 1)
			returning id, kind, source, inputs, time_ms, memory_mb, output_bytes
			""";

	static final List<String> JAVA_KINDS = List.of(Job.JAVA);

	static final List<String> AWS_KINDS = List.of(Job.AWS_CLI, Job.AWS_TF);

	private final RunnerConfig config;

	private Connection connection;

	public JobQueue(RunnerConfig config) {
		this.config = config;
	}

	Connection connection() throws SQLException {
		if (connection == null || connection.isClosed() || !connection.isValid(2)) {
			if (connection != null) {
				try {
					connection.close();
				}
				catch (SQLException ignored) {
				}
			}
			Properties props = new Properties();
			props.setProperty("user", config.dbUser());
			props.setProperty("password", config.dbPassword());
			props.setProperty("ApplicationName", "sob-runner " + config.runnerId());
			props.setProperty("connectTimeout", "5");
			props.setProperty("socketTimeout", "30");
			props.setProperty("options", "-c statement_timeout=5s");
			connection = DriverManager.getConnection(config.dbUrl(), props);
			connection.setAutoCommit(true);
		}
		return connection;
	}

	/** Claims the oldest queued Java job (exercises, incident labs). */
	public Optional<Job> claim() throws SQLException {
		return claim(JAVA_KINDS);
	}

	/** Claims the oldest queued job of one of {@code kinds}. */
	public Optional<Job> claim(List<String> kinds) throws SQLException {
		try (PreparedStatement statement = connection().prepareStatement(CLAIM)) {
			statement.setString(1, config.runnerId());
			statement.setLong(2, config.compileTimeout().toMillis());
			statement.setArray(3, connection().createArrayOf("text", kinds.toArray()));
			try (ResultSet row = statement.executeQuery()) {
				if (!row.next()) {
					return Optional.empty();
				}
				Array inputs = row.getArray("inputs");
				List<String> list = Arrays.asList((String[]) inputs.getArray());
				return Optional.of(new Job(row.getObject("id", UUID.class), row.getString("kind"), row.getString("source"), list,
						row.getInt("time_ms"), row.getInt("memory_mb"), row.getInt("output_bytes")));
			}
		}
	}

	/** Only the runner holding the claim can finish a job, and only once. */
	public boolean complete(UUID id, String resultJson) throws SQLException {
		try (PreparedStatement statement = connection().prepareStatement("""
				update code_job set status = 'DONE', result = ?::jsonb, finished_at = now(), lease_until = null
				where id = ? and runner_id = ? and status = 'RUNNING'
				""")) {
			statement.setString(1, resultJson);
			statement.setObject(2, id);
			statement.setString(3, config.runnerId());
			return statement.executeUpdate() == 1;
		}
	}

	public boolean fail(UUID id, String error) throws SQLException {
		try (PreparedStatement statement = connection().prepareStatement("""
				update code_job set status = 'FAILED', error = left(?, 300), finished_at = now(), lease_until = null
				where id = ? and runner_id = ? and status = 'RUNNING'
				""")) {
			statement.setString(1, error);
			statement.setObject(2, id);
			statement.setString(3, config.runnerId());
			return statement.executeUpdate() == 1;
		}
	}

	public void heartbeat(int slots, int busy, String version) throws SQLException {
		heartbeat(slots, busy, 0, 0, version);
	}

	/** Java sandboxes in {@code slots}/{@code busy}, AWS lab sandboxes apart: the API counts each pool on its own. */
	public void heartbeat(int slots, int busy, int awsSlots, int awsBusy, String version) throws SQLException {
		try (PreparedStatement statement = connection().prepareStatement("""
				insert into code_runner (id, slots, busy, aws_slots, aws_busy, version) values (?, ?, ?, ?, ?, ?)
				on conflict (id) do update set slots = excluded.slots, busy = excluded.busy,
				    aws_slots = excluded.aws_slots, aws_busy = excluded.aws_busy, seen_at = now()
				""")) {
			statement.setString(1, config.runnerId());
			statement.setInt(2, slots);
			statement.setInt(3, busy);
			statement.setInt(4, awsSlots);
			statement.setInt(5, awsBusy);
			statement.setString(6, version);
			statement.executeUpdate();
		}
	}

	public void deregister() throws SQLException {
		try (PreparedStatement statement = connection().prepareStatement("delete from code_runner where id = ?")) {
			statement.setString(1, config.runnerId());
			statement.executeUpdate();
		}
	}

	@Override
	public void close() {
		if (connection != null) {
			try {
				connection.close();
			}
			catch (SQLException ignored) {
			}
		}
	}

}
