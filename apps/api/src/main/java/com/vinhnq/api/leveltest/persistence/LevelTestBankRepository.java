package com.vinhnq.api.leveltest.persistence;

import com.vinhnq.api.leveltest.domain.LevelTestAdmin.Range;
import com.vinhnq.api.leveltest.domain.LevelTestBank.ProblemStats;
import com.vinhnq.api.leveltest.domain.LevelTestBank.Recent;
import com.vinhnq.api.leveltest.domain.LevelTestBank.Stats;
import com.vinhnq.api.leveltest.domain.LevelTestBank.Toggle;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/**
 * The level test question bank (12/12/2026): per-question and per-problem aggregates over the attempts of a range (one
 * query each, in Postgres) and the owner's on / off switches in level_test_override.
 */
@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class LevelTestBankRepository {

	private final JdbcClient jdbc;

	// --- stats ----------------------------------------------------------------------------------------------

	/**
	 * Round-1 numbers per question slug of attempts started in the range ({@code slug} null = every question). Quarters by
	 * round-1 score are taken over every attempt of the range that finished round 1 (ntile, ties broken by id).
	 */
	public List<Stats> questionStats(Range range, String slug) {
		Map<String, Object> params = new HashMap<>();
		String where = rangeWhere("a.started_at", range, params);
		String bySlug = "";
		if (slug != null) {
			bySlug = " and i.slug = :slug";
			params.put("slug", slug);
		}
		return jdbc.sql("""
				with scored as (
				    select a.id, ntile(4) over (order by a.mcq_score, a.id) as quarter
				    from level_test_attempt a
				    where a.mcq_score is not null and %s
				)
				select i.slug,
				       count(*) filter (where i.answered_at is not null) as asked,
				       count(*) filter (where i.correct) as correct,
				       count(*) filter (where i.timed_out) as timed_out,
				       count(*) filter (where i.answered_at is not null and i.pick is null and not i.timed_out) as skipped,
				       round(avg(extract(epoch from (i.answered_at - i.served_at)) * 1000)
				             filter (where i.answered_at is not null and i.served_at is not null and not i.timed_out)) as average_ms,
				       count(*) filter (where s.quarter = 4 and i.answered_at is not null) as top_asked,
				       count(*) filter (where s.quarter = 4 and i.correct) as top_correct,
				       count(*) filter (where s.quarter = 1 and i.answered_at is not null) as bottom_asked,
				       count(*) filter (where s.quarter = 1 and i.correct) as bottom_correct,
				       max(i.served_at) as last_asked
				from level_test_item i
				join level_test_attempt a on a.id = i.attempt_id
				left join scored s on s.id = a.id
				where %s%s
				group by i.slug""".formatted(where, where, bySlug))
			.params(params)
			.query((rs, n) -> {
				Number average = (Number) rs.getObject("average_ms");
				return new Stats(rs.getString("slug"), rs.getLong("asked"), rs.getLong("correct"),
						rs.getLong("timed_out"), rs.getLong("skipped"), average == null ? null : average.longValue(),
						rs.getLong("top_asked"), rs.getLong("top_correct"), rs.getLong("bottom_asked"),
						rs.getLong("bottom_correct"), instant(rs, "last_asked"));
			})
			.list();
	}

	/** How many answers of the range picked each original option (0-3) of one question. */
	public long[] picks(Range range, String slug) {
		Map<String, Object> params = new HashMap<>();
		String where = rangeWhere("a.started_at", range, params);
		params.put("slug", slug);
		long[] counts = new long[4];
		jdbc.sql("""
				select i.pick, count(*) as n
				from level_test_item i join level_test_attempt a on a.id = i.attempt_id
				where i.slug = :slug and i.pick is not null and %s
				group by i.pick""".formatted(where))
			.params(params)
			.query((rs, n) -> {
				int pick = rs.getInt("pick");
				if (pick >= 0 && pick < counts.length) {
					counts[pick] = rs.getLong("n");
				}
				return pick;
			})
			.list();
		return counts;
	}

	/** The latest answers of one question (any range), newest first. */
	public List<Recent> recent(String slug, int limit) {
		return jdbc.sql("""
				select a.id, a.public_id, a.user_id, u.email, u.name, a.mcq_score, i.served_at, i.answered_at, i.pick,
				       i.correct, i.timed_out
				from level_test_item i
				join level_test_attempt a on a.id = i.attempt_id
				join app_user u on u.id = a.user_id
				where i.slug = :slug
				order by a.started_at desc, a.id desc limit :limit""")
			.param("slug", slug)
			.param("limit", limit)
			.query((rs, n) -> {
				Instant served = instant(rs, "served_at");
				Instant answered = instant(rs, "answered_at");
				return new Recent(rs.getLong("id"), rs.getString("public_id"), rs.getLong("user_id"),
						rs.getString("email"), rs.getString("name"), served, rs.getObject("pick", Integer.class),
						rs.getObject("correct", Boolean.class), rs.getBoolean("timed_out"),
						served == null || answered == null || rs.getBoolean("timed_out") ? null
								: answered.toEpochMilli() - served.toEpochMilli(),
						rs.getObject("mcq_score", Integer.class));
			})
			.list();
	}

	/** Round-2 numbers per problem of attempts started in the range that reached round 2. */
	public List<ProblemStats> problemStats(Range range) {
		Map<String, Object> params = new HashMap<>();
		String where = rangeWhere("a.started_at", range, params);
		return jdbc.sql("""
				select a.code_problem as slug, count(*) as attempts,
				       count(*) filter (where a.code_total is not null) as submitted,
				       count(*) filter (where a.code_total > 0 and a.code_passed = a.code_total) as all_passed,
				       cast(avg(a.code_passed) filter (where a.code_total is not null) as float8) as average_passed,
				       cast(avg(a.code_total) filter (where a.code_total is not null) as float8) as average_total,
				       cast(avg(a.code_score) filter (where a.code_score is not null) as float8) as average_score
				from level_test_attempt a
				where a.code_problem is not null and %s
				group by a.code_problem""".formatted(where))
			.params(params)
			.query((rs, n) -> new ProblemStats(rs.getString("slug"), rs.getLong("attempts"), rs.getLong("submitted"),
					rs.getLong("all_passed"), rs.getObject("average_passed", Double.class),
					rs.getObject("average_total", Double.class), rs.getObject("average_score", Double.class)))
			.list();
	}

	// --- on / off -------------------------------------------------------------------------------------------

	/** The switches of one kind by slug, with who changed each last. */
	public Map<String, Toggle> toggles(String kind) {
		Map<String, Toggle> toggles = new HashMap<>();
		jdbc.sql("""
				select o.slug, o.enabled, o.note, o.updated_by, o.updated_at, u.name, u.email
				from level_test_override o left join app_user u on u.id = o.updated_by
				where o.kind = :kind""")
			.param("kind", kind)
			.query((rs, n) -> toggles.put(rs.getString("slug"),
					new Toggle(rs.getBoolean("enabled"), rs.getString("note"), rs.getObject("updated_by", Long.class),
							rs.getString("name"), rs.getString("email"), instant(rs, "updated_at"))))
			.list();
		return toggles;
	}

	/** Slugs of one kind the builder must never pick. */
	public Set<String> disabled(String kind) {
		return new HashSet<>(jdbc.sql("select slug from level_test_override where kind = :kind and not enabled")
			.param("kind", kind)
			.query(String.class)
			.list());
	}

	public void save(String kind, String slug, boolean enabled, String note, long actorId, Instant now) {
		jdbc.sql("""
				insert into level_test_override (kind, slug, enabled, note, updated_by, updated_at)
				values (:kind, :slug, :enabled, :note, :actor, :now)
				on conflict (kind, slug) do update set enabled = excluded.enabled, note = excluded.note,
				    updated_by = excluded.updated_by, updated_at = excluded.updated_at""")
			.param("kind", kind)
			.param("slug", slug)
			.param("enabled", enabled)
			.param("note", note)
			.param("actor", actorId)
			.param("now", Timestamp.from(now))
			.update();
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

	private static Instant instant(ResultSet rs, String column) throws SQLException {
		Timestamp value = rs.getTimestamp(column);
		return value == null ? null : value.toInstant();
	}

}
