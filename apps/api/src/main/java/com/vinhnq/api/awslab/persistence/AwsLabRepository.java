package com.vinhnq.api.awslab.persistence;

import com.vinhnq.api.awslab.domain.AwsResult;
import com.vinhnq.api.awslab.domain.LabRun;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.Collectors;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import tools.jackson.databind.json.JsonMapper;

/** aws_lab_run: one row per AWS lab run (id = code_job.id), kept after the job is purged for progress and stats. */
@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class AwsLabRepository {

	private final JdbcClient jdbc;

	private final JsonMapper json;

	public void insert(UUID id, long userId, String lab, String script) {
		jdbc.sql("insert into aws_lab_run (id, user_id, lab, script) values (:id, :userId, :lab, :script)")
			.param("id", id)
			.param("userId", userId)
			.param("lab", lab)
			.param("script", script)
			.update();
	}

	public Optional<LabRun> find(UUID id, long userId) {
		return jdbc.sql("""
				select id, user_id, lab, script, status, passed, checks::text, created_at, finished_at
				from aws_lab_run where id = :id and user_id = :userId
				""").param("id", id).param("userId", userId).query(this::run).optional();
	}

	/** The member's latest run of a lab (restores the editor). */
	public Optional<LabRun> latest(long userId, String lab) {
		return jdbc.sql("""
				select id, user_id, lab, script, status, passed, checks::text, created_at, finished_at
				from aws_lab_run where user_id = :userId and lab = :lab order by created_at desc limit 1
				""").param("userId", userId).param("lab", lab).query(this::run).optional();
	}

	public boolean passed(long userId, String lab) {
		return jdbc.sql("select exists (select 1 from aws_lab_run where user_id = :userId and lab = :lab and passed)")
			.param("userId", userId)
			.param("lab", lab)
			.query(Boolean.class)
			.single();
	}

	public Map<String, LabRun.Progress> progress(long userId) {
		return jdbc.sql("""
				select lab, count(*) as runs, bool_or(coalesce(passed, false)) as passed, max(created_at) as last_at
				from aws_lab_run where user_id = :userId group by lab
				""")
			.param("userId", userId)
			.query((rs, n) -> new LabRun.Progress(rs.getString("lab"), rs.getInt("runs"), rs.getBoolean("passed"),
					instant(rs.getTimestamp("last_at"))))
			.list()
			.stream()
			.collect(Collectors.toMap(LabRun.Progress::lab, p -> p));
	}

	public long runsLastDay(long userId) {
		return jdbc
			.sql("select count(*) from aws_lab_run where user_id = :userId and created_at > now() - interval '24 hours'")
			.param("userId", userId)
			.query(Long.class)
			.single();
	}

	/** Stores the verdict once: false when another request graded the run first. */
	public boolean saveResult(UUID id, AwsResult result, Integer queueMs, Integer runMs) {
		return jdbc.sql("""
				update aws_lab_run set status = 'DONE', passed = :passed, checks = cast(:checks as jsonb),
				    queue_ms = :queueMs, run_ms = :runMs, finished_at = now()
				where id = :id and status = 'QUEUED'
				""")
			.param("passed", result.passed())
			.param("checks", json.writeValueAsString(result))
			.param("queueMs", queueMs)
			.param("runMs", runMs)
			.param("id", id)
			.update() == 1;
	}

	public void saveFailed(UUID id) {
		jdbc.sql("update aws_lab_run set status = 'FAILED', finished_at = now() where id = :id and status = 'QUEUED'")
			.param("id", id)
			.update();
	}

	/** Claim / finish times of the job behind a run (null once code_job was purged). */
	public record Timing(Integer queueMs, Integer runMs) {
	}

	public Timing timing(UUID id) {
		return jdbc.sql("""
				select (extract(epoch from claimed_at - created_at) * 1000)::int as queue_ms,
				       (extract(epoch from finished_at - claimed_at) * 1000)::int as run_ms
				from code_job where id = :id
				""")
			.param("id", id)
			.query((rs, n) -> new Timing((Integer) rs.getObject("queue_ms"), (Integer) rs.getObject("run_ms")))
			.optional()
			.orElse(new Timing(null, null));
	}

	/** Admin: one row per day (Vietnam time) over the last {@code days}. */
	public List<LabRun.Day> days(int days) {
		return jdbc.sql("""
				select to_char(date_trunc('day', created_at at time zone 'Asia/Ho_Chi_Minh'), 'YYYY-MM-DD') as day,
				       count(*) as runs,
				       count(*) filter (where passed) as passed,
				       count(*) filter (where status = 'FAILED') as failed,
				       count(distinct user_id) as members,
				       avg(run_ms)::int as avg_run_ms,
				       avg(queue_ms)::int as avg_queue_ms
				from aws_lab_run where created_at > now() - make_interval(days => :days)
				group by 1 order by 1 desc
				""")
			.param("days", days)
			.query((rs, n) -> new LabRun.Day(rs.getString("day"), rs.getInt("runs"), rs.getInt("passed"), rs.getInt("failed"),
					rs.getInt("members"), (Integer) rs.getObject("avg_run_ms"), (Integer) rs.getObject("avg_queue_ms")))
			.list();
	}

	/** Admin: per lab over the last {@code days}. */
	public List<LabRun.LabStat> labs(int days) {
		return jdbc.sql("""
				select lab, count(*) as runs, count(*) filter (where passed) as passed,
				       count(distinct user_id) as members, avg(run_ms)::int as avg_run_ms
				from aws_lab_run where created_at > now() - make_interval(days => :days)
				group by lab order by lab
				""")
			.param("days", days)
			.query((rs, n) -> new LabRun.LabStat(rs.getString("lab"), rs.getInt("runs"), rs.getInt("passed"),
					rs.getInt("members"), (Integer) rs.getObject("avg_run_ms")))
			.list();
	}

	private LabRun run(ResultSet rs, int row) throws SQLException {
		String checks = rs.getString("checks");
		return new LabRun(rs.getObject("id", UUID.class), rs.getLong("user_id"), rs.getString("lab"),
				rs.getString("script"), rs.getString("status"), (Boolean) rs.getObject("passed"),
				checks == null ? null : json.readValue(checks, AwsResult.class), instant(rs.getTimestamp("created_at")),
				instant(rs.getTimestamp("finished_at")));
	}

	private static Instant instant(Timestamp timestamp) {
		return timestamp == null ? null : timestamp.toInstant();
	}

}
