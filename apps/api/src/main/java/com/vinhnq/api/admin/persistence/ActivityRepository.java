package com.vinhnq.api.admin.persistence;

import com.vinhnq.api.admin.domain.ActivityDay;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/**
 * Admin "Hoạt động": one Vietnam day aggregated in SQL from the tables that record member activity (see
 * {@link ActivityDay} for which source backs which number). Each source is a small range scan on its day or time
 * index; the per-member rows are grouped in the database and paged by keyset on (score, id). Reads the tables
 * directly, like {@link PeopleRepository}, so the admin module depends on no other module.
 */
@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class ActivityRepository {

	/** A non-negative integer counter of the progress day log, 0 when missing or not a number. */
	private static String counter(String field) {
		return "greatest(0, coalesce(case when jsonb_typeof(x.d -> '%1$s') = 'number' then floor((x.d ->> '%1$s')::numeric) end, 0))::int"
			.formatted(field);
	}

	/**
	 * One row per member and source: questions, posts, mocks, trial_mocks, runs, submits, challenges, checkouts,
	 * orders, paid, first_at, last_at. Params: day (date), dayKey (its ISO text), from / to (the day's bounds).
	 */
	private static final String SIGNALS = """
			with signals (user_id, questions, posts, mocks, trial_mocks, runs, submits, challenges, checkouts, orders,
			              paid, first_at, last_at) as (
			  select p.user_id, %s, %s, %s, 0, 0, 0, 0, 0, 0, 0,
			         case when p.updated_at < :to then p.updated_at end, case when p.updated_at < :to then p.updated_at end
			  from user_progress p
			  cross join lateral (select p.data -> 'days' -> cast(:dayKey as text) as d) x
			  where p.updated_at >= :from and jsonb_typeof(x.d) = 'object'
			  union all
			  select user_id, 0, 0, 0, 0, count(*) filter (where mode = 'RUN'), count(*) filter (where mode = 'SUBMIT'),
			         0, 0, 0, 0, min(created_at), max(created_at)
			  from code_job where created_at >= :from and created_at < :to group by user_id
			  union all
			  select user_id, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, at, coalesce(correct_at, at)
			  from daily_challenge_done where day = :day
			  union all
			  select user_id, 0, 0, 0, 0, 0, 0, 0, count(*) filter (where event = 'checkout_opened'), 0, 0,
			         min(created_at), max(created_at)
			  from funnel_event where day = :day and user_id is not null group by user_id
			  union all
			  select user_id, 0, 0, 0, count(distinct item) filter (where kind = 'MOCK'), 0, 0, 0, 0, 0, 0,
			         min(first_at), max(first_at)
			  from pro_trial_use where day = :day group by user_id
			  union all
			  select user_id, 0, 0, 0, 0, 0, 0, 0, 0, count(*) filter (where created_at >= :from and created_at < :to),
			         count(*) filter (where confirmed_at >= :from and confirmed_at < :to),
			         min(created_at) filter (where created_at >= :from and created_at < :to),
			         max(created_at) filter (where created_at >= :from and created_at < :to)
			  from payment_order
			  where (created_at >= :from and created_at < :to) or (confirmed_at >= :from and confirmed_at < :to)
			  group by user_id
			  union all
			  select user_id, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, min(first_at), max(last_at)
			  from question_view where day = :day group by user_id
			  union all
			  select id, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
			         least(case when created_at >= :from and created_at < :to then created_at end,
			               case when last_login_at >= :from and last_login_at < :to then last_login_at end),
			         greatest(case when created_at >= :from and created_at < :to then created_at end,
			                  case when last_login_at >= :from and last_login_at < :to then last_login_at end)
			  from app_user
			  where (created_at >= :from and created_at < :to) or (last_login_at >= :from and last_login_at < :to)
			),
			members as (
			  select s.user_id, sum(s.questions)::int as questions, sum(s.posts)::int as posts,
			         greatest(sum(s.mocks), sum(s.trial_mocks))::int as mocks, sum(s.runs)::int as runs,
			         sum(s.submits)::int as submits, sum(s.challenges)::int as challenges,
			         sum(s.checkouts)::int as checkouts, sum(s.orders)::int as orders, sum(s.paid)::int as paid,
			         min(s.first_at) as first_at, max(s.last_at) as last_at
			  from signals s
			  join app_user u on u.id = s.user_id
			  join role r on r.id = u.role_id
			  where r.key not in ('OWNER', 'ADMIN')
			  group by s.user_id
			),
			scored as (
			  select m.*, (m.questions + m.posts + m.mocks + m.runs + m.submits + m.challenges + m.checkouts + m.orders)
			         as score
			  from members m
			)
			""".formatted(counter("cards"), counter("topics"), counter("interviews"));

	private final JdbcClient jdbc;

	/** Members active in [from, to), most activity first; {@code after} null for the first page. */
	public List<ActivityDay.Row> page(LocalDate day, Instant from, Instant to, ActivityDay.Cursor after, int limit) {
		String keyset = after == null ? "" : "where (s.score, s.user_id) < (:afterScore, :afterId)";
		var sql = jdbc.sql(SIGNALS + """
				select s.*, u.name, u.email, u.avatar_url, u.created_at, coalesce(p.active, false) as pro_active
				from scored s
				join app_user u on u.id = s.user_id
				""" + PeopleRepository.LIVE_PRO + keyset + """

				order by s.score desc, s.user_id desc
				limit :limit
				""");
		sql = bind(sql, day, from, to).param("limit", limit);
		if (after != null) {
			sql = sql.param("afterScore", after.score()).param("afterId", after.id());
		}
		return sql.query(ActivityRepository::row).list();
	}

	public ActivityDay.Kpis kpis(LocalDate day, Instant from, Instant to) {
		return bind(jdbc.sql(SIGNALS + """
				select count(*) as active, coalesce(sum(questions), 0) as questions, coalesce(sum(posts), 0) as posts,
				       coalesce(sum(runs), 0) as runs, coalesce(sum(submits), 0) as submits,
				       coalesce(sum(mocks), 0) as mocks, coalesce(sum(challenges), 0) as challenges,
				       (select count(*) from app_user u join role r on r.id = u.role_id
				        where u.created_at >= :from and u.created_at < :to and r.key not in ('OWNER', 'ADMIN')) as signups,
				       (select count(*) from funnel_event where day = :day and event = 'checkout_opened') as checkouts,
				       (select count(*) from payment_order where created_at >= :from and created_at < :to) as orders,
				       (select count(*) from payment_order where confirmed_at >= :from and confirmed_at < :to) as paid
				from scored
				"""), day, from, to)
			.query((rs, n) -> new ActivityDay.Kpis(rs.getInt("active"), rs.getInt("signups"), rs.getInt("questions"),
					rs.getInt("posts"), rs.getInt("runs"), rs.getInt("submits"), rs.getInt("mocks"),
					rs.getInt("challenges"), rs.getInt("checkouts"), rs.getInt("orders"), rs.getInt("paid")))
			.single();
	}

	private static JdbcClient.StatementSpec bind(JdbcClient.StatementSpec sql, LocalDate day, Instant from,
			Instant to) {
		return sql.param("day", day)
			.param("dayKey", day.toString())
			.param("from", Timestamp.from(from))
			.param("to", Timestamp.from(to));
	}

	private static ActivityDay.Row row(ResultSet rs, int n) throws SQLException {
		return new ActivityDay.Row(rs.getLong("user_id"), rs.getString("name"), rs.getString("email"),
				rs.getString("avatar_url"), instant(rs.getTimestamp("created_at")), rs.getBoolean("pro_active"),
				rs.getInt("questions"), rs.getInt("posts"), rs.getInt("runs"), rs.getInt("submits"), rs.getInt("mocks"),
				rs.getInt("challenges"), rs.getInt("checkouts"), rs.getInt("orders"), rs.getInt("paid"),
				instant(rs.getTimestamp("first_at")), instant(rs.getTimestamp("last_at")), rs.getInt("score"));
	}

	private static Instant instant(Timestamp value) {
		return value == null ? null : value.toInstant();
	}

}
