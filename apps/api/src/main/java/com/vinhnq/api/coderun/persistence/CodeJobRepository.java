package com.vinhnq.api.coderun.persistence;

import com.vinhnq.api.coderun.domain.CodeJob;
import com.vinhnq.api.coderun.domain.ExerciseProgress;
import com.vinhnq.api.coderun.domain.GradedRun;
import com.vinhnq.api.coderun.domain.NewJob;
import com.vinhnq.api.coderun.domain.RawRun;
import com.vinhnq.api.coderun.domain.RunMode;
import com.vinhnq.api.coderun.domain.RunStatus;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import tools.jackson.databind.json.JsonMapper;

/**
 * code_job is the queue shared with every runner host (they claim with FOR UPDATE SKIP LOCKED, see
 * apps/runner). The API inserts, counts for rate limits, grades and cleans up; it never claims.
 */
@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class CodeJobRepository {

	/** Namespace of the per-user advisory lock (contributions use their own). */
	private static final long LOCK_NAMESPACE = 0x434F44454A4F42L << 8;

	private final JdbcClient jdbc;

	private final JsonMapper json;

	/** Serialises run requests of one user for the rest of the transaction, on every API replica. */
	public void lockUser(long userId) {
		jdbc.sql("select 1 from (select pg_advisory_xact_lock(:key)) as locked").param("key", LOCK_NAMESPACE ^ userId)
			.query(Integer.class)
			.single();
	}

	public record Usage(long lastMinute, long lastDay, long active, Instant oldestInMinute, Instant oldestInDay) {
	}

	public Usage usage(long userId) {
		return jdbc.sql("""
				select count(*) filter (where created_at > now() - interval '1 minute') as last_minute,
				       count(*) as last_day,
				       count(*) filter (where status in ('QUEUED', 'RUNNING')) as active,
				       min(created_at) filter (where created_at > now() - interval '1 minute') as oldest_minute,
				       min(created_at) as oldest_day
				from code_job where user_id = :userId and created_at > now() - interval '24 hours'
				""").param("userId", userId).query((rs, n) -> new Usage(rs.getLong(1), rs.getLong(2), rs.getLong(3),
				instant(rs.getTimestamp(4)), instant(rs.getTimestamp(5)))).single();
	}

	/** Queued Java jobs (exercises, incident labs). */
	public long countToday(long userId, String exercise) {
		return jdbc.sql("""
				select count(*) from code_job
				where user_id = :userId and exercise = :exercise and created_at > now() - interval '24 hours'
				""").param("userId", userId).param("exercise", exercise).query(Long.class).single();
	}

	public long queued() {
		return jdbc.sql("select count(*) from code_job where status = 'QUEUED' and kind = 'JAVA'")
			.query(Long.class)
			.single();
	}

	/** Queued AWS lab jobs. */
	public long queuedAws() {
		return jdbc.sql("select count(*) from code_job where status = 'QUEUED' and kind <> 'JAVA'")
			.query(Long.class)
			.single();
	}

	/** AWS lab sandbox slots of runners seen within {@code within}. */
	public long onlineAwsSlots(Duration within) {
		return jdbc
			.sql("select coalesce(sum(aws_slots), 0) from code_runner where seen_at > now() - make_interval(secs => :secs)")
			.param("secs", within.toSeconds())
			.query(Long.class)
			.single();
	}

	/** Mean claim-to-finish time of AWS lab jobs of this kind over the last day (null when none ran). */
	public Long averageRunMs(String kind) {
		return jdbc.sql("""
				select (avg(extract(epoch from finished_at - claimed_at)) * 1000)::bigint from code_job
				where kind = :kind and status = 'DONE' and finished_at > now() - interval '1 day'
				""").param("kind", kind).query(Long.class).optional().orElse(null);
	}

	/** Sum of sandbox slots of runners seen within {@code within}: 0 means nobody would run a new job. */
	public long onlineSlots(Duration within) {
		return jdbc.sql("select coalesce(sum(slots), 0) from code_runner where seen_at > now() - make_interval(secs => :secs)")
			.param("secs", within.toSeconds())
			.query(Long.class)
			.single();
	}

	/** Insert and wake the runners (NOTIFY is delivered when the transaction commits). */
	public void insert(NewJob job) {
		jdbc.sql("""
				insert into code_job (id, user_id, exercise, mode, source, inputs, time_ms, memory_mb, output_bytes, kind)
				values (:id, :userId, :exercise, :mode, :source, :inputs, :timeMs, :memoryMb, :outputBytes, :kind)
				""")
			.param("kind", job.kind())
			.param("id", job.id())
			.param("userId", job.userId())
			.param("exercise", job.exercise())
			.param("mode", job.mode().name())
			.param("source", job.source())
			.param("inputs", job.inputs().toArray(String[]::new))
			.param("timeMs", job.timeMs())
			.param("memoryMb", job.memoryMb())
			.param("outputBytes", job.outputBytes())
			.update();
		jdbc.sql("select pg_notify('code_job', '')").query((rs, n) -> 1).list();
	}

	public Optional<CodeJob> find(UUID id, long userId) {
		return jdbc.sql("""
				select id, user_id, exercise, mode, status, result::text, graded::text, error, created_at, finished_at
				from code_job where id = :id and user_id = :userId
				""").param("id", id).param("userId", userId).query(this::job).optional();
	}

	/** Jobs ahead of this one in its pool's queue (0 = next): Java and AWS lab jobs queue apart. */
	public long position(UUID id) {
		return jdbc.sql("""
				select count(*) from code_job q, code_job me
				where me.id = :id and q.status = 'QUEUED' and q.created_at < me.created_at
				  and (q.kind = 'JAVA') = (me.kind = 'JAVA')
				""").param("id", id).query(Long.class).single();
	}

	/** Stores the verdicts once: false when another request graded this job first (so counters move only once). */
	public boolean saveGraded(UUID id, GradedRun graded) {
		return jdbc.sql("update code_job set graded = cast(:graded as jsonb) where id = :id and graded is null")
			.param("graded", json.writeValueAsString(graded))
			.param("id", id)
			.update() == 1;
	}

	/** Counts one graded run in code_progress (single upsert; the row is keyed by member and exercise). */
	public void recordGraded(long userId, String exercise, RunMode mode, boolean failedSubmit, boolean solved) {
		jdbc.sql("""
				insert into code_progress (user_id, exercise, runs, submits, failed_submits, solved_at, last_at)
				values (:userId, :exercise, :run, :submit, :failed, case when :solved then now() end, now())
				on conflict (user_id, exercise) do update set
				    runs = code_progress.runs + excluded.runs,
				    submits = code_progress.submits + excluded.submits,
				    failed_submits = code_progress.failed_submits + excluded.failed_submits,
				    solved_at = coalesce(code_progress.solved_at, excluded.solved_at),
				    last_at = now()
				""")
			.param("userId", userId)
			.param("exercise", exercise)
			.param("run", mode == RunMode.RUN ? 1 : 0)
			.param("submit", mode == RunMode.SUBMIT ? 1 : 0)
			.param("failed", failedSubmit ? 1 : 0)
			.param("solved", solved)
			.update();
	}

	/** Every exercise this member touched, in one query on the primary key's prefix. */
	public List<ExerciseProgress> progress(long userId) {
		return jdbc.sql("""
				select exercise, runs, submits, failed_submits, solved_at, last_at
				from code_progress where user_id = :userId
				""").param("userId", userId).query(this::progressRow).list();
	}

	public Optional<ExerciseProgress> progress(long userId, String exercise) {
		return jdbc.sql("""
				select exercise, runs, submits, failed_submits, solved_at, last_at
				from code_progress where user_id = :userId and exercise = :exercise
				""").param("userId", userId).param("exercise", exercise).query(this::progressRow).optional();
	}

	private ExerciseProgress progressRow(ResultSet rs, int row) throws SQLException {
		return new ExerciseProgress(rs.getString("exercise"), rs.getInt("runs"), rs.getInt("submits"),
				rs.getInt("failed_submits"), instant(rs.getTimestamp("solved_at")), instant(rs.getTimestamp("last_at")));
	}

	public void markSolved(long userId, String exercise, UUID jobId) {
		jdbc.sql("""
				insert into code_solved (user_id, exercise, job_id) values (:userId, :exercise, :jobId)
				on conflict (user_id, exercise) do nothing
				""").param("userId", userId).param("exercise", exercise).param("jobId", jobId).update();
	}

	/** Runner died mid-job (lease ran out) or nobody claimed the job in time. */
	public int failAbandoned(Duration queueTimeout) {
		return failAbandoned(queueTimeout, queueTimeout);
	}

	/** AWS lab jobs get their own (longer) queue timeout: few slots, slow jobs. */
	public int failAbandoned(Duration queueTimeout, Duration awsQueueTimeout) {
		int lost = jdbc.sql("""
				update code_job set status = 'FAILED', error = 'runner lost', finished_at = now(), lease_until = null
				where status = 'RUNNING' and lease_until < now()
				""").update();
		int stale = jdbc.sql("""
				update code_job set status = 'FAILED', error = 'no runner picked the job up', finished_at = now()
				where status = 'QUEUED' and created_at < now() - make_interval(secs =>
				    case when kind = 'JAVA' then :secs else :awsSecs end)
				""").param("secs", queueTimeout.toSeconds()).param("awsSecs", awsQueueTimeout.toSeconds()).update();
		return lost + stale;
	}

	public int purge(Duration retention) {
		int jobs = jdbc.sql("delete from code_job where created_at < now() - make_interval(secs => :secs)")
			.param("secs", retention.toSeconds())
			.update();
		jdbc.sql("delete from code_runner where seen_at < now() - interval '1 day'").update();
		return jobs;
	}

	private CodeJob job(ResultSet rs, int row) throws SQLException {
		String raw = rs.getString("result");
		String graded = rs.getString("graded");
		return new CodeJob(rs.getObject("id", UUID.class), rs.getLong("user_id"), rs.getString("exercise"),
				RunMode.valueOf(rs.getString("mode")), RunStatus.valueOf(rs.getString("status")),
				raw == null ? null : json.readValue(raw, RawRun.class),
				graded == null ? null : json.readValue(graded, GradedRun.class), rs.getString("error"),
				instant(rs.getTimestamp("created_at")), instant(rs.getTimestamp("finished_at")));
	}

	private static Instant instant(Timestamp timestamp) {
		return timestamp == null ? null : timestamp.toInstant();
	}

}
