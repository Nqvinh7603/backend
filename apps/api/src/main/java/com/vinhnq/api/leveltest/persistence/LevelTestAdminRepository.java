package com.vinhnq.api.leveltest.persistence;

import com.vinhnq.api.leveltest.domain.LevelTest.Signals;
import com.vinhnq.api.leveltest.domain.LevelTestAdmin;
import com.vinhnq.api.leveltest.domain.LevelTestAdmin.CodeRound;
import com.vinhnq.api.leveltest.domain.LevelTestAdmin.Filter;
import com.vinhnq.api.leveltest.domain.LevelTestAdmin.PrizeWon;
import com.vinhnq.api.leveltest.domain.LevelTestAdmin.Question;
import com.vinhnq.api.leveltest.domain.LevelTestAdmin.Range;
import com.vinhnq.api.leveltest.domain.LevelTestAdmin.Row;
import com.vinhnq.api.leveltest.domain.LevelTestRules;
import java.sql.Array;
import java.sql.Date;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/**
 * Read-only admin queries over level_test_attempt / level_test_item (11/12/2026). Every number is an aggregate in
 * Postgres (one query per block, no per-row lookups); the attempts list is keyset by id with an offset for page jumps.
 */
@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class LevelTestAdminRepository {

	private static final String ROW_COLUMNS = """
			a.id, a.public_id, a.user_id, u.email, u.name, a.tier, a.status, a.started_at, a.mcq_finished_at,
			a.finished_at, a.seconds, a.total, a.mcq_correct, a.mcq_score, a.score, a.level, a.code_problem,
			a.code_passed, a.code_total, a.code_score, a.verified, a.flags, a.focus_losses, a.fullscreen_exits,
			a.paste_attempts, a.max_insert""";

	private final JdbcClient jdbc;

	// --- summary --------------------------------------------------------------------------------------------

	/** Counts of the attempts started in the range (one aggregate query). */
	public Counts counts(Range range) {
		Map<String, Object> params = new HashMap<>();
		String where = rangeWhere("a.started_at", range, params);
		return jdbc.sql("""
				select count(*) as started,
				       count(*) filter (where a.status = 'done') as finished,
				       count(distinct a.user_id) as members,
				       cast(avg(a.score) filter (where a.status = 'done') as float8) as average_score,
				       count(*) filter (where a.status = 'done' and a.level = 'junior') as junior,
				       count(*) filter (where a.status = 'done' and a.level = 'middle') as middle,
				       count(*) filter (where a.status = 'done' and a.level = 'senior') as senior,
				       count(*) filter (where a.code_problem is not null) as code_attempts,
				       count(*) filter (where a.code_total is not null) as code_submitted,
				       count(*) filter (where a.code_total > 0 and a.code_passed = a.code_total) as code_all_passed,
				       cast(avg(a.code_score) filter (where a.code_score is not null) as float8) as code_average
				from level_test_attempt a
				where %s""".formatted(where))
			.params(params)
			.query((rs, n) -> new Counts(rs.getLong("started"), rs.getLong("finished"), rs.getLong("members"),
					rs.getObject("average_score", Double.class), rs.getLong("junior"), rs.getLong("middle"),
					rs.getLong("senior"), rs.getLong("code_attempts"), rs.getLong("code_submitted"),
					rs.getLong("code_all_passed"), rs.getObject("code_average", Double.class)))
			.single();
	}

	public record Counts(long started, long finished, long members, Double averageScore, long junior, long middle,
			long senior, long codeAttempts, long codeSubmitted, long codeAllPassed, Double codeAverage) {
	}

	/**
	 * Members whose first finished attempt (ever) is in the range, and how many of them have a confirmed Pro / Max
	 * order confirmed within {@code days} days after that attempt finished: {firstFinishers, buyers}.
	 */
	public long[] conversion(Range range, int days) {
		Map<String, Object> params = new HashMap<>();
		params.put("days", days);
		String where = rangeWhere("f.at", range, params);
		return jdbc.sql("""
				with f as (
				    select user_id, min(finished_at) as at from level_test_attempt
				    where status = 'done' group by user_id
				)
				select count(*) as finishers,
				       count(*) filter (where exists (
				           select 1 from payment_order o
				           where o.user_id = f.user_id and o.status = 'CONFIRMED' and o.tier in ('PRO', 'MAX')
				             and o.confirmed_at >= f.at and o.confirmed_at < f.at + make_interval(days => :days))) as buyers
				from f
				where %s""".formatted(where))
			.params(params)
			.query((rs, n) -> new long[] { rs.getLong("finishers"), rs.getLong("buyers") })
			.single();
	}

	// --- topics ---------------------------------------------------------------------------------------------

	/**
	 * Round-1 questions per interview topic of attempts started in the range: answered or timed out, right ones, average
	 * time of the answered ones (ms). Topics never asked are absent.
	 */
	public List<LevelTestAdmin.TopicStat> topics(Range range) {
		Map<String, Object> params = new HashMap<>();
		String where = rangeWhere("a.started_at", range, params);
		return jdbc.sql("""
				select i.topic, min(i.area) as area,
				       count(*) filter (where i.answered_at is not null) as answers,
				       count(*) filter (where i.correct) as correct,
				       round(avg(extract(epoch from (i.answered_at - i.served_at)) * 1000)
				             filter (where i.answered_at is not null and i.served_at is not null and not i.timed_out)) as average_ms
				from level_test_item i join level_test_attempt a on a.id = i.attempt_id
				where %s
				group by i.topic""".formatted(where))
			.params(params)
			.query((rs, n) -> {
				long answers = rs.getLong("answers");
				long correct = rs.getLong("correct");
				Number average = (Number) rs.getObject("average_ms");
				return new LevelTestAdmin.TopicStat(rs.getString("topic"), rs.getString("area"), answers, correct,
						answers == 0 ? 0 : (int) Math.round(correct * 100.0 / answers),
						average == null ? null : average.longValue());
			})
			.list();
	}

	// --- attempts list --------------------------------------------------------------------------------------

	/** Newest first; {@code cursor} (last id seen) wins over {@code offset}. */
	public List<Row> page(Filter filter, Long cursor, int offset, int limit) {
		Map<String, Object> params = new HashMap<>();
		String where = filterWhere(filter, params);
		if (cursor != null) {
			where += " and a.id < :cursor";
			params.put("cursor", cursor);
		}
		params.put("limit", limit);
		params.put("offset", cursor != null ? 0 : offset);
		return jdbc.sql("""
				select %s
				from level_test_attempt a join app_user u on u.id = a.user_id
				where %s
				order by a.id desc limit :limit offset :offset""".formatted(ROW_COLUMNS, where))
			.params(params)
			.query((rs, n) -> row(rs))
			.list();
	}

	public long count(Filter filter) {
		Map<String, Object> params = new HashMap<>();
		String where = filterWhere(filter, params);
		return jdbc.sql("select count(*) from level_test_attempt a join app_user u on u.id = a.user_id where " + where)
			.params(params)
			.query(Long.class)
			.single();
	}

	// --- one attempt ----------------------------------------------------------------------------------------

	public Optional<Row> row(long id) {
		return jdbc.sql("select " + ROW_COLUMNS
				+ " from level_test_attempt a join app_user u on u.id = a.user_id where a.id = :id")
			.param("id", id)
			.query((rs, n) -> row(rs))
			.optional();
	}

	/** Language, round 2 and the dates not in the row: {lang, code round, code started, shared}. */
	public Extra extra(long id) {
		return jdbc.sql("""
				select lang, code_problem, code_started_at, code_passed, code_total, code_score,
				       cardinality(code_jobs) as submissions, code_source, shared_at
				from level_test_attempt where id = :id""")
			.param("id", id)
			.query((rs, n) -> new Extra(rs.getString("lang"),
					rs.getString("code_problem") == null ? null
							: new CodeRound(rs.getString("code_problem"), instant(rs, "code_started_at"),
									rs.getObject("code_passed", Integer.class), rs.getObject("code_total", Integer.class),
									rs.getObject("code_score", Integer.class), rs.getInt("submissions"),
									rs.getString("code_source")),
					instant(rs, "code_started_at"), instant(rs, "shared_at")))
			.single();
	}

	public record Extra(String lang, CodeRound code, Instant codeStartedAt, Instant sharedAt) {
	}

	public List<Question> questions(long attemptId) {
		return jdbc.sql("""
				select position, slug, topic, area, level, answer, options, served_at, answered_at, pick, correct, timed_out
				from level_test_item where attempt_id = :id order by position""")
			.param("id", attemptId)
			.query((rs, n) -> {
				Instant served = instant(rs, "served_at");
				Instant answered = instant(rs, "answered_at");
				return new Question(rs.getInt("position"), rs.getString("slug"), rs.getString("topic"),
						rs.getString("area"), rs.getString("level"), rs.getInt("answer"),
						rs.getObject("pick", Integer.class), ints(rs.getArray("options")),
						rs.getObject("correct", Boolean.class), rs.getBoolean("timed_out"), served, answered,
						served == null || answered == null ? null : answered.toEpochMilli() - served.toEpochMilli());
			})
			.list();
	}

	public List<PrizeWon> prizes(long attemptId) {
		return jdbc.sql("""
				select id, week_start, rank, revoked_at, revoke_reason from level_test_prize
				where attempt_id = :id order by week_start desc""")
			.param("id", attemptId)
			.query((rs, n) -> new PrizeWon(rs.getLong("id"), rs.getObject("week_start", Date.class).toLocalDate(),
					rs.getInt("rank"), instant(rs, "revoked_at"), rs.getString("revoke_reason")))
			.list();
	}

	// --- helpers --------------------------------------------------------------------------------------------

	private static String rangeWhere(String column, Range range, Map<String, Object> params) {
		StringBuilder where = new StringBuilder("true");
		if (range.from() != null) {
			where.append(" and ").append(column).append(" >= :from");
			params.put("from", Timestamp.from(range.from()));
		}
		if (range.to() != null) {
			where.append(" and ").append(column).append(" < :to");
			params.put("to", Timestamp.from(range.to()));
		}
		return where.toString();
	}

	private static String filterWhere(Filter filter, Map<String, Object> params) {
		StringBuilder where = new StringBuilder(rangeWhere("a.started_at", filter.range(), params));
		if (filter.level() != null) {
			where.append(" and a.level = :level");
			params.put("level", filter.level());
		}
		if (filter.verified() != null) {
			where.append(filter.verified() ? " and a.status = 'done' and a.verified" : " and a.status = 'done' and not a.verified");
		}
		if (filter.flagged() != null) {
			where.append(filter.flagged() ? " and cardinality(a.flags) > 0" : " and cardinality(a.flags) = 0");
		}
		if (filter.tier() != null) {
			where.append(" and a.tier = :tier");
			params.put("tier", filter.tier());
		}
		if (filter.status() != null) {
			where.append(" and a.status = :status");
			params.put("status", filter.status());
		}
		if (filter.query() != null) {
			String escaped = filter.query().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
			params.put("pattern", "%" + escaped + "%");
			where.append(" and (lower(u.email) like :pattern or lower(u.name) like :pattern)");
		}
		return where.toString();
	}

	private static Row row(ResultSet rs) throws SQLException {
		Integer mcqScore = rs.getObject("mcq_score", Integer.class);
		return new Row(rs.getLong("id"), rs.getString("public_id"), rs.getLong("user_id"), rs.getString("email"),
				rs.getString("name"), rs.getString("tier"), rs.getString("status"), instant(rs, "started_at"),
				instant(rs, "mcq_finished_at"), instant(rs, "finished_at"), rs.getObject("seconds", Integer.class),
				rs.getInt("total"), rs.getObject("mcq_correct", Integer.class), mcqScore,
				mcqScore == null ? null : LevelTestRules.levelOf(mcqScore).key(), rs.getObject("score", Integer.class),
				rs.getString("level"), rs.getString("code_problem"), rs.getObject("code_passed", Integer.class),
				rs.getObject("code_total", Integer.class), rs.getObject("code_score", Integer.class),
				rs.getBoolean("verified"), strings(rs.getArray("flags")),
				new Signals(rs.getInt("focus_losses"), rs.getInt("fullscreen_exits"), rs.getInt("paste_attempts"),
						rs.getInt("max_insert")));
	}

	private static List<String> strings(Array array) throws SQLException {
		return array == null ? List.of() : Arrays.stream((Object[]) array.getArray()).map(Object::toString).toList();
	}

	private static List<Integer> ints(Array array) throws SQLException {
		return array == null ? List.of()
				: Arrays.stream((Object[]) array.getArray()).map(o -> ((Number) o).intValue()).toList();
	}

	private static Instant instant(ResultSet rs, String column) throws SQLException {
		Timestamp value = rs.getTimestamp(column);
		return value == null ? null : value.toInstant();
	}

}
