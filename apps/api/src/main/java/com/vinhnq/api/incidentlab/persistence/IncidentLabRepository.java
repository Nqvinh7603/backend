package com.vinhnq.api.incidentlab.persistence;

import com.vinhnq.api.incidentlab.domain.Attempt;
import com.vinhnq.api.incidentlab.domain.LabProgress;
import com.vinhnq.api.incidentlab.domain.VerifyGrader;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

/** incident_lab_attempt and incident_lab_run (V51). Every query is keyed by the member, so one never reads another's. */
@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class IncidentLabRepository {

	private static final String COLUMNS = """
			id, user_id, slug, status, started_at, hints_used, root_cause, root_cause_correct, fixed_at, verify_runs, score,
			finished_at""";

	private static final TypeReference<Map<String, String>> FILES = new TypeReference<>() {
	};

	private final JdbcClient jdbc;

	private final JsonMapper json;

	/** Progress per lab for the list page (labs never tried are absent). */
	public Map<String, LabProgress> progress(long userId) {
		Map<String, LabProgress> out = new LinkedHashMap<>();
		jdbc.sql("""
				select slug, count(*) as attempts, max(score) filter (where status = 'RESOLVED') as best,
				       bool_or(status = 'ACTIVE') as active, max(started_at) as last_at
				from incident_lab_attempt where user_id = :user group by slug
				""").param("user", userId).query(rs -> {
			int best = rs.getInt("best");
			out.put(rs.getString("slug"), new LabProgress(rs.getInt("attempts"), rs.wasNull() ? null : best,
					rs.getBoolean("active"), instant(rs.getTimestamp("last_at"))));
		});
		return out;
	}

	/** Inserts an ACTIVE attempt unless one exists (partial unique index); returns the active one either way. */
	public Attempt startOrResume(long userId, String slug) {
		jdbc.sql("""
				insert into incident_lab_attempt (id, user_id, slug) values (:id, :user, :slug)
				on conflict (user_id, slug) where status = 'ACTIVE' do nothing
				""").param("id", UUID.randomUUID()).param("user", userId).param("slug", slug).update();
		return active(userId, slug).orElseThrow();
	}

	public Optional<Attempt> active(long userId, String slug) {
		return jdbc.sql("select " + COLUMNS + " from incident_lab_attempt where user_id = :user and slug = :slug and status = 'ACTIVE'")
			.param("user", userId)
			.param("slug", slug)
			.query(this::attempt)
			.optional();
	}

	/** The active attempt, else the most recent finished one. */
	public Optional<Attempt> latest(long userId, String slug) {
		return jdbc.sql("select " + COLUMNS + """
				 from incident_lab_attempt where user_id = :user and slug = :slug
				order by (status = 'ACTIVE') desc, started_at desc limit 1
				""").param("user", userId).param("slug", slug).query(this::attempt).optional();
	}

	/** Row-locked for the rest of the transaction: hints, answers and verdicts of one attempt are serialised. */
	public Optional<Attempt> lock(UUID id, long userId) {
		return jdbc.sql("select " + COLUMNS + " from incident_lab_attempt where id = :id and user_id = :user for update")
			.param("id", id)
			.param("user", userId)
			.query(this::attempt)
			.optional();
	}

	public Optional<Attempt> find(UUID id, long userId) {
		return jdbc.sql("select " + COLUMNS + " from incident_lab_attempt where id = :id and user_id = :user")
			.param("id", id)
			.param("user", userId)
			.query(this::attempt)
			.optional();
	}

	public void revealHint(UUID id) {
		jdbc.sql("update incident_lab_attempt set hints_used = hints_used + 1 where id = :id").param("id", id).update();
	}

	public void answer(UUID id, String option, boolean correct) {
		jdbc.sql("""
				update incident_lab_attempt set root_cause = :option, root_cause_correct = :correct, root_cause_at = now()
				where id = :id and root_cause is null
				""").param("option", option).param("correct", correct).param("id", id).update();
	}

	public void markFixed(UUID id) {
		jdbc.sql("update incident_lab_attempt set fixed_at = coalesce(fixed_at, now()) where id = :id").param("id", id).update();
	}

	public void finish(UUID id, Attempt.Status status, int score) {
		jdbc.sql("""
				update incident_lab_attempt set status = :status, score = :score, finished_at = now()
				where id = :id and status = 'ACTIVE'
				""").param("status", status.name()).param("score", score).param("id", id).update();
	}

	/** {@code files}: the editable files as submitted (to map compiler errors back), dropped once graded. */
	public record Run(UUID jobId, UUID attemptId, String nonce, Map<String, String> files, VerifyGrader.Result result) {
	}

	public void insertRun(UUID jobId, UUID attemptId, String nonce, Map<String, String> files) {
		jdbc.sql("""
				insert into incident_lab_run (job_id, attempt_id, nonce, files)
				values (:job, :attempt, :nonce, cast(:files as jsonb))
				""")
			.param("job", jobId)
			.param("attempt", attemptId)
			.param("nonce", nonce)
			.param("files", json.writeValueAsString(files))
			.update();
		jdbc.sql("update incident_lab_attempt set verify_runs = verify_runs + 1 where id = :id").param("id", attemptId).update();
	}

	public Optional<Run> run(UUID jobId, UUID attemptId) {
		return jdbc.sql("""
				select job_id, attempt_id, nonce, files::text, result::text from incident_lab_run
				where job_id = :job and attempt_id = :attempt
				""")
			.param("job", jobId)
			.param("attempt", attemptId)
			.query((rs, n) -> {
				String files = rs.getString("files");
				String result = rs.getString("result");
				return new Run(rs.getObject("job_id", UUID.class), rs.getObject("attempt_id", UUID.class),
						rs.getString("nonce"), files == null ? Map.of() : json.readValue(files, FILES),
						result == null ? null : json.readValue(result, VerifyGrader.Result.class));
			})
			.optional();
	}

	/** Stores the verdict once (false when another request stored it first). */
	public boolean saveVerdict(UUID jobId, VerifyGrader.Result result) {
		return jdbc.sql("""
				update incident_lab_run set passed = :passed, result = cast(:result as jsonb), files = null
				where job_id = :job and result is null
				""").param("passed", result.fixed()).param("result", json.writeValueAsString(result)).param("job", jobId).update() == 1;
	}

	private Attempt attempt(ResultSet rs, int row) throws SQLException {
		boolean correct = rs.getBoolean("root_cause_correct");
		Boolean rootCauseCorrect = rs.wasNull() ? null : correct;
		int score = rs.getInt("score");
		Integer scoreValue = rs.wasNull() ? null : score;
		return new Attempt(rs.getObject("id", UUID.class), rs.getLong("user_id"), rs.getString("slug"),
				Attempt.Status.valueOf(rs.getString("status")), instant(rs.getTimestamp("started_at")),
				rs.getInt("hints_used"), rs.getString("root_cause"), rootCauseCorrect, instant(rs.getTimestamp("fixed_at")),
				rs.getInt("verify_runs"), scoreValue, instant(rs.getTimestamp("finished_at")));
	}

	private static Instant instant(Timestamp timestamp) {
		return timestamp == null ? null : timestamp.toInstant();
	}

}
