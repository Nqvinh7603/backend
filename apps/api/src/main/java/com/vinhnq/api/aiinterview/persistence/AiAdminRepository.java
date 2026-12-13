package com.vinhnq.api.aiinterview.persistence;

import com.vinhnq.api.aiinterview.domain.AiAdminView;
import com.vinhnq.api.aiinterview.domain.AiAdminView.Call;
import com.vinhnq.api.aiinterview.domain.AiAdminView.Filter;
import com.vinhnq.api.aiinterview.domain.AiAdminView.MemberRow;
import com.vinhnq.api.aiinterview.domain.AiAdminView.MemberSort;
import com.vinhnq.api.aiinterview.domain.AiAdminView.SessionRow;
import com.vinhnq.api.aiinterview.domain.AiAdminView.Status;
import com.vinhnq.api.aiinterview.domain.Grade;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/**
 * Admin reads of who used the AI (analytics.read): sessions with their member, one session in full, per-member usage.
 * Chat usage comes from ai_call only (counts and cost); otto_message (the chat text) is never read here.
 */
@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class AiAdminRepository {

	private static final ZoneId ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

	private static final String SESSION_SELECT = """
			select s.id, s.user_id, u.email, u.name, s.tier, s.lang, s.level, s.topic, s.created_at, s.finished_at,
			       s.deleted_at, it.total, it.answered_items, it.avg_score,
			       coalesce(cc.cost, 0) as cost, coalesce(cc.calls, 0) as calls, coalesce(cc.ok_answers, 0) as ok_answers
			from ai_interview_session s
			join app_user u on u.id = s.user_id
			left join lateral (select count(*) as total, count(score) as answered_items, avg(score) as avg_score
			                   from ai_interview_item i where i.session_id = s.id) it on true
			left join lateral (select sum(cost_usd) as cost, count(*) as calls,
			                          count(*) filter (where outcome = 'OK' and kind = 'ANSWER') as ok_answers
			                   from ai_call c where c.session_id = s.id) cc on true
			""";

	private final JdbcClient jdbc;

	// --- sessions ---------------------------------------------------------------------------------------------

	public List<SessionRow> sessions(Filter filter, int offset, int limit) {
		Map<String, Object> params = new HashMap<>();
		String where = sessionWhere(filter, params);
		params.put("limit", limit);
		params.put("offset", offset);
		return jdbc.sql(SESSION_SELECT + " where " + where + " order by s.id desc limit :limit offset :offset")
			.params(params)
			.query((rs, n) -> sessionRow(rs))
			.list();
	}

	public long countSessions(Filter filter) {
		Map<String, Object> params = new HashMap<>();
		String where = sessionWhere(filter, params);
		return jdbc.sql("select count(*) from ai_interview_session s join app_user u on u.id = s.user_id where " + where)
			.params(params)
			.query(Long.class)
			.single();
	}

	public Optional<SessionRow> session(long id) {
		return jdbc.sql(SESSION_SELECT + " where s.id = :id").param("id", id).query((rs, n) -> sessionRow(rs)).optional();
	}

	/** The session's questions in order with answers and grading (none once the member deleted the session). */
	public List<ItemRow> items(long sessionId) {
		return jdbc.sql("select * from ai_interview_item where session_id = :s order by position")
			.param("s", sessionId)
			.query((rs, n) -> new ItemRow(rs.getInt("position"), rs.getString("slug"), rs.getString("topic"),
					rs.getString("title"), rs.getString("answer"), grade(rs.getString("grade")),
					rs.getString("follow_answer"), grade(rs.getString("follow_grade")), instant(rs, "answered_at")))
			.list();
	}

	public record ItemRow(int position, String slug, String topic, String title, String answer, Grade grade,
			String followAnswer, Grade followGrade, Instant answeredAt) {
	}

	/** The session's Claude calls, oldest first, with the question position each one graded. */
	public List<AiAdminView.PositionedCall> calls(long sessionId) {
		return jdbc.sql("""
				select id, position, kind, outcome, model, input_tokens, output_tokens, cache_write_tokens,
				       cache_read_tokens, cost_usd, created_at
				from ai_call where session_id = :s order by id""")
			.param("s", sessionId)
			.query((rs, n) -> new AiAdminView.PositionedCall(rs.getObject("position", Integer.class),
					new Call(rs.getLong("id"), rs.getString("kind"), rs.getString("outcome"), rs.getString("model"),
							rs.getInt("input_tokens"), rs.getInt("output_tokens"), rs.getInt("cache_write_tokens"),
							rs.getInt("cache_read_tokens"), rs.getBigDecimal("cost_usd"), instant(rs, "created_at"))))
			.list();
	}

	private static String sessionWhere(Filter filter, Map<String, Object> params) {
		StringBuilder where = new StringBuilder("true");
		if (filter.from() != null) {
			where.append(" and s.created_at >= :from");
			params.put("from", Timestamp.from(filter.from().atStartOfDay(ZONE).toInstant()));
		}
		if (filter.to() != null) {
			where.append(" and s.created_at < :to");
			params.put("to", Timestamp.from(filter.to().plusDays(1).atStartOfDay(ZONE).toInstant()));
		}
		if (filter.tier() != null) {
			where.append(" and s.tier = :tier");
			params.put("tier", filter.tier());
		}
		if (filter.status() != null) {
			where.append(switch (filter.status()) {
				case IN_PROGRESS -> " and s.deleted_at is null and s.finished_at is null";
				case FINISHED -> " and s.deleted_at is null and s.finished_at is not null";
				case DELETED -> " and s.deleted_at is not null";
			});
		}
		appendQuery(filter.query(), where, params);
		return where.toString();
	}

	private static SessionRow sessionRow(ResultSet rs) throws SQLException {
		boolean deleted = rs.getTimestamp("deleted_at") != null;
		Instant finished = instant(rs, "finished_at");
		Status status = deleted ? Status.DELETED : finished != null ? Status.FINISHED : Status.IN_PROGRESS;
		double avg = rs.getDouble("avg_score");
		boolean noScore = rs.wasNull();
		return new SessionRow(rs.getLong("id"), rs.getLong("user_id"), rs.getString("email"), rs.getString("name"),
				rs.getString("tier"), rs.getString("lang"), rs.getString("level"), rs.getString("topic"),
				instant(rs, "created_at"), finished, status, deleted ? null : rs.getInt("total"),
				deleted ? rs.getInt("ok_answers") : rs.getInt("answered_items"),
				deleted || noScore ? null : Math.round(avg * 10) / 10.0, rs.getBigDecimal("cost"), rs.getInt("calls"));
	}

	// --- members ----------------------------------------------------------------------------------------------

	private static final String MEMBER_AGG = """
			with agg as (
			    select c.user_id,
			           count(*) filter (where c.kind in ('ANSWER', 'FOLLOW') and c.outcome = 'OK' and c.local_day = :today) as a_today,
			           count(*) filter (where c.kind in ('ANSWER', 'FOLLOW') and c.outcome = 'OK' and c.local_day >= :d7) as a_7d,
			           count(*) filter (where c.kind in ('ANSWER', 'FOLLOW') and c.outcome = 'OK' and c.local_day >= :d30) as a_30d,
			           count(*) filter (where c.kind = 'CHAT' and c.outcome = 'OK' and c.local_day = :today) as o_today,
			           count(*) filter (where c.kind = 'CHAT' and c.outcome = 'OK' and c.local_day >= :d7) as o_7d,
			           count(*) filter (where c.kind = 'CHAT' and c.outcome = 'OK' and c.local_day >= :d30) as o_30d,
			           coalesce(sum(c.cost_usd) filter (where c.local_day between :from and :to), 0) as cost,
			           coalesce(sum(c.cost_usd) filter (where c.local_day between :from and :to and c.kind <> 'CHAT'), 0) as i_cost,
			           coalesce(sum(c.cost_usd) filter (where c.local_day between :from and :to and c.kind = 'CHAT'), 0) as o_cost,
			           max(c.created_at) as last_at,
			           (array_agg(c.tier order by c.created_at desc) filter (where c.tier is not null))[1] as last_tier,
			           bool_or(c.local_day between :from and :to) as in_range
			    from ai_call c
			    where c.user_id is not null and c.local_day >= :since
			    group by c.user_id
			)
			""";

	public List<MemberRow> members(Filter filter, LocalDate today, MemberSort sort, int offset, int limit) {
		Map<String, Object> params = new HashMap<>();
		String where = memberWhere(filter, today, params);
		params.put("limit", limit);
		params.put("offset", offset);
		String order = sort == MemberSort.RECENT ? "a.last_at desc, a.user_id" : "a.cost desc, a.last_at desc, a.user_id";
		return jdbc.sql(MEMBER_AGG + """
				select a.*, u.email, u.name from agg a join app_user u on u.id = a.user_id
				where %s order by %s limit :limit offset :offset""".formatted(where, order))
			.params(params)
			.query((rs, n) -> new MemberRow(rs.getLong("user_id"), rs.getString("email"), rs.getString("name"),
					rs.getString("last_tier"), rs.getInt("a_today"), rs.getInt("a_7d"), rs.getInt("a_30d"),
					rs.getInt("o_today"), rs.getInt("o_7d"), rs.getInt("o_30d"), rs.getBigDecimal("cost"),
					rs.getBigDecimal("i_cost"), rs.getBigDecimal("o_cost"), instant(rs, "last_at")))
			.list();
	}

	public long countMembers(Filter filter, LocalDate today) {
		Map<String, Object> params = new HashMap<>();
		String where = memberWhere(filter, today, params);
		return jdbc.sql(MEMBER_AGG + "select count(*) from agg a join app_user u on u.id = a.user_id where " + where)
			.params(params)
			.query(Long.class)
			.single();
	}

	/** Range defaults to the last 30 days ending today; the counts are always today / 7 / 30 days. */
	private static String memberWhere(Filter filter, LocalDate today, Map<String, Object> params) {
		LocalDate d30 = today.minusDays(29);
		LocalDate from = filter.from() == null ? d30 : filter.from();
		LocalDate to = filter.to() == null ? today : filter.to();
		params.put("today", today);
		params.put("d7", today.minusDays(6));
		params.put("d30", d30);
		params.put("from", from);
		params.put("to", to);
		params.put("since", from.isBefore(d30) ? from : d30);
		StringBuilder where = new StringBuilder("a.in_range");
		if (filter.tier() != null) {
			where.append(" and a.last_tier = :tier");
			params.put("tier", filter.tier());
		}
		appendQuery(filter.query(), where, params);
		return where.toString();
	}

	// --- helpers ----------------------------------------------------------------------------------------------

	private static void appendQuery(String query, StringBuilder where, Map<String, Object> params) {
		if (query == null || query.isBlank()) {
			return;
		}
		String escaped = query.trim()
			.toLowerCase(java.util.Locale.ROOT)
			.replace("\\", "\\\\")
			.replace("%", "\\%")
			.replace("_", "\\_");
		params.put("pattern", "%" + escaped + "%");
		where.append(" and (lower(u.email) like :pattern or lower(coalesce(u.name, '')) like :pattern)");
	}

	private static Grade grade(String json) {
		return json == null ? null : GradeJson.read(json);
	}

	private static Instant instant(ResultSet rs, String column) throws SQLException {
		Timestamp t = rs.getTimestamp(column);
		return t == null ? null : t.toInstant();
	}

}
