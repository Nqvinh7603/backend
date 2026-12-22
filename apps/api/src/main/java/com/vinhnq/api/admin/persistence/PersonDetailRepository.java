package com.vinhnq.api.admin.persistence;

import com.vinhnq.api.admin.domain.Person;
import com.vinhnq.api.admin.domain.PersonDetail;
import com.vinhnq.api.admin.domain.PersonDetail.Account;
import com.vinhnq.api.admin.domain.PersonDetail.ActiveDay;
import com.vinhnq.api.admin.domain.PersonDetail.Auth;
import com.vinhnq.api.admin.domain.PersonDetail.Boards;
import com.vinhnq.api.admin.domain.PersonDetail.Code;
import com.vinhnq.api.admin.domain.PersonDetail.Exercise;
import com.vinhnq.api.admin.domain.PersonDetail.FunnelEvent;
import com.vinhnq.api.admin.domain.PersonDetail.Grant;
import com.vinhnq.api.admin.domain.PersonDetail.Inviter;
import com.vinhnq.api.admin.domain.PersonDetail.Onboarding;
import com.vinhnq.api.admin.domain.PersonDetail.Order;
import com.vinhnq.api.admin.domain.PersonDetail.ProRequest;
import com.vinhnq.api.admin.domain.PersonDetail.QuestionView;
import com.vinhnq.api.admin.domain.PersonDetail.Referral;
import com.vinhnq.api.admin.domain.PersonDetail.SavedItem;
import com.vinhnq.api.admin.domain.PersonDetail.Signup;
import com.vinhnq.api.admin.domain.PersonDetail.TrialUse;
import java.sql.Date;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/**
 * The owner's read-only view of one account. Reads the tables directly (like {@link PeopleRepository}) so the admin
 * module depends on no feature module's internals. Every statement is keyed by the user id on a primary key or index
 * prefix (app_user, user_progress, code_progress, pro_trial_use, onboarding, question_view_user_first_ix,
 * pro_request_user_ix, referral, board_user_position_idx + card_board_idx, spring_session_ix3) and every list has a
 * LIMIT. Two exceptions, both small and bounded: funnel_event goes by its primary key's day range (90 days), and
 * payment_order (no user index; one row per transfer) is filtered by user. Selected columns never include password
 * hashes, tokens, IP / user-agent / session hashes, session ids or board / card content.
 */
@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class PersonDetailRepository {

	/** Vietnam calendar day, like question_view.day, pro_trial_use.day and funnel_event.day. */
	private static final String TODAY = "(now() at time zone 'Asia/Ho_Chi_Minh')::date";

	/** A jsonb member that must be an object, else an empty object (the Store is written by browsers). */
	private static String object(String path) {
		return "(case when jsonb_typeof(" + path + ") = 'object' then " + path + " else '{}'::jsonb end)";
	}

	private static String number(String path) {
		return "(case when jsonb_typeof(" + path + ") = 'number' then (" + path.replace("->'", "->>'") + ")::numeric end)";
	}

	private static String title(String alias) {
		return "case when :lang = 'en' then coalesce(" + alias + ".title_en, " + alias + ".title_vi) else coalesce("
				+ alias + ".title_vi, " + alias + ".title_en) end";
	}

	private final JdbcClient jdbc;

	public Optional<Account> account(long userId) {
		String sql = """
				select u.id, u.email, u.name, u.avatar_url, u.status, u.created_at, u.last_login_at, u.notify_new_posts,
				       u.google_sub is not null as google, r.key as role_key, r.name as role_name,
				       pc.user_id is not null as has_password, pc.verified_at is not null as password_verified,
				       gh.username as github_username, gh.linked_at as github_linked_at,
				       ss.source as signup_source, ss.created_at as signup_at,
				       (select max(s.last_access_time) from spring_session s where s.principal_name = :principal) as last_seen_ms,
				       (select max(a.at) from audit_log a where a.target = :target and a.action = 'impersonation.start') as last_impersonated_at,
				       up.last_seen_at as presence_at, """ + PeopleRepository.ONLINE + " as online,\n" + """
				       coalesce(p.active, false) as pro_active, p.expires_at as pro_expires_at,
				       p.primary_source as pro_primary_source, p.paid as pro_paid, p.tier as pro_tier,
				       """ + PeopleRepository.TIER_EXPIRES + " as pro_tier_expires_at,\n" + PeopleRepository.PRO_SOURCE + """
				from app_user u join role r on r.id = u.role_id
				""" + PeopleRepository.LIVE_PRO + """
				left join entitlement ce on ce.id = p.current_id
				left join password_credential pc on pc.user_id = u.id
				left join user_identity gh on gh.user_id = u.id and gh.provider = 'github'
				left join signup_source ss on ss.user_id = u.id
				left join user_presence up on up.user_id = u.id
				where u.id = :id
				""";
		return jdbc.sql(sql)
			.param("id", userId)
			.param("principal", Long.toString(userId))
			.param("target", "user:" + userId)
			.query((rs, n) -> {
				long lastSeen = rs.getLong("last_seen_ms");
				Instant seen = rs.wasNull() ? null : Instant.ofEpochMilli(lastSeen);
				Person.Pro pro = rs.getBoolean("pro_active")
						? new Person.Pro(rs.getString("pro_source"), instant(rs, "pro_expires_at"),
								rs.getString("pro_primary_source"), rs.getBoolean("pro_paid"),
								rs.getString("pro_tier") == null ? "PRO" : rs.getString("pro_tier"),
								instant(rs, "pro_tier_expires_at"))
						: null;
				String source = rs.getString("signup_source");
				return new Account(rs.getLong("id"), rs.getString("email"), rs.getString("name"),
						rs.getString("avatar_url"), rs.getString("role_key"), rs.getString("role_name"),
						rs.getString("status"), instant(rs, "created_at"), instant(rs, "last_login_at"), seen,
						rs.getBoolean("notify_new_posts"),
						new Auth(rs.getBoolean("google"), rs.getBoolean("has_password"),
								rs.getBoolean("password_verified"), rs.getString("github_username"),
								instant(rs, "github_linked_at")),
						pro, source == null ? null : new Signup(source, instant(rs, "signup_at")),
						instant(rs, "last_impersonated_at"), instant(rs, "presence_at"), rs.getBoolean("online"));
			})
			.optional();
	}

	public Onboarding onboarding(long userId) {
		return jdbc.sql("""
				select answer_at, code_at, simulation_at, completed_at, dismissed_at from onboarding where user_id = :id
				""")
			.param("id", userId)
			.query((rs, n) -> new Onboarding(instant(rs, "answer_at"), instant(rs, "code_at"),
					instant(rs, "simulation_at"), instant(rs, "completed_at"), instant(rs, "dismissed_at")))
			.optional()
			.orElse(null);
	}

	/** Learned interview cards, those due before {@code dueBefore}, and live saved marks of the synced Store (one row by primary key). */
	public int[] progressCounts(long userId, long dueBefore) {
		String cards = object("up.data->'cards'");
		String saved = object("up.data->'saved'");
		String sql = "select (select count(*) from jsonb_each(" + cards + ") c where c.key like 'kb-%') as learned,"
				+ " (select count(*) from jsonb_each(" + cards + ") c where c.key like 'kb-%' and "
				+ number("c.value->'due'") + " < :dueBefore) as due,"
				+ " (select count(*) from jsonb_each(" + saved + ") s where jsonb_typeof(s.value) = 'object'"
				+ " and s.value->'off' is null) as saved"
				+ " from user_progress up where up.user_id = :id";
		return jdbc.sql(sql)
			.param("id", userId)
			.param("dueBefore", dueBefore)
			.query((rs, n) -> new int[] { rs.getInt("learned"), rs.getInt("due"), rs.getInt("saved") })
			.optional()
			.orElse(new int[] { 0, 0, 0 });
	}

	/** Newest live saved marks ("post:<slug>", "question:kb-<slug>") with their catalog title. */
	public List<SavedItem> recentSaved(long userId, String lang) {
		String at = number("s.value->'at'");
		String sql = "select split_part(s.key, ':', 1) as type,"
				+ " case when s.key like 'question:kb-%' then substr(s.key, 13) else substr(s.key, strpos(s.key, ':') + 1) end as slug,"
				+ " " + at + " as at_ms, " + title("ci") + " as title"
				+ " from user_progress up cross join jsonb_each(" + object("up.data->'saved'") + ") s"
				+ " left join content_item ci on ci.content_type = split_part(s.key, ':', 1)"
				+ " and ci.slug = case when s.key like 'question:kb-%' then substr(s.key, 13) else substr(s.key, strpos(s.key, ':') + 1) end"
				+ " where up.user_id = :id and jsonb_typeof(s.value) = 'object' and s.value->'off' is null"
				+ " order by at_ms desc nulls last limit :limit";
		return jdbc.sql(sql)
			.param("id", userId)
			.param("lang", lang)
			.param("limit", PersonDetail.SAVED_LIMIT)
			.query((rs, n) -> {
				long ms = rs.getLong("at_ms");
				return new SavedItem(rs.getString("type"), rs.getString("slug"), rs.getString("title"),
						rs.wasNull() ? null : Instant.ofEpochMilli(ms));
			})
			.list();
	}

	/** The newest 100 view rows (index user_id, first_at desc), summed per (day, question), newest 10. */
	public List<QuestionView> recentViews(long userId, String lang) {
		String sql = "select q.question, q.day, sum(q.hits)::int as hits, max(q.last_at) as last_at, " + title("ci")
				+ " as title from (select question, day, hits, last_at from question_view where user_id = :id"
				+ " order by first_at desc limit 100) q"
				+ " left join content_item ci on ci.content_type = 'question' and ci.slug = split_part(q.question, '/', 2)"
				+ " group by q.question, q.day, ci.title_vi, ci.title_en"
				+ " order by max(q.last_at) desc limit :limit";
		return jdbc.sql(sql)
			.param("id", userId)
			.param("lang", lang)
			.param("limit", PersonDetail.VIEWS_LIMIT)
			.query((rs, n) -> new QuestionView(rs.getString("question"), rs.getString("title"),
					day(rs, "day"), rs.getInt("hits")))
			.list();
	}

	public Code code(long userId) {
		int[] counts = jdbc.sql("""
				select count(*) as total, count(*) filter (where solved_at is not null) as solved
				from code_progress where user_id = :id
				""")
			.param("id", userId)
			.query((rs, n) -> new int[] { rs.getInt("total"), rs.getInt("solved") })
			.single();
		List<Exercise> recent = jdbc.sql("""
				select exercise, runs, submits, solved_at, last_at from code_progress where user_id = :id
				order by last_at desc limit :limit
				""")
			.param("id", userId)
			.param("limit", PersonDetail.CODE_LIMIT)
			.query((rs, n) -> new Exercise(rs.getString("exercise"), rs.getInt("runs"), rs.getInt("submits"),
					instant(rs, "solved_at"), instant(rs, "last_at")))
			.list();
		return new Code(counts[0], counts[1], recent);
	}

	public List<TrialUse> trial(long userId) {
		return jdbc.sql("select kind, count(*) filter (where day = " + TODAY + ")::int as today, count(*)::int as week"
				+ " from pro_trial_use where user_id = :id and day > " + TODAY + " - 7 group by kind order by kind")
			.param("id", userId)
			.query((rs, n) -> new TrialUse(rs.getString("kind"), rs.getInt("today"), rs.getInt("week")))
			.list();
	}

	/** Counts only, never titles or descriptions. */
	public Boards boards(long userId) {
		return jdbc.sql("""
				select (select count(*) from board where user_id = :id)::int as boards,
				       (select count(*) from card c where c.board_id in (select b.id from board b where b.user_id = :id))::int as cards
				""")
			.param("id", userId)
			.query((rs, n) -> new Boards(rs.getInt("boards"), rs.getInt("cards")))
			.single();
	}

	public List<FunnelEvent> funnel(long userId) {
		return jdbc.sql("select day, event, detail, created_at from funnel_event where day > " + TODAY
				+ " - 90 and user_id = :id order by created_at desc limit :limit")
			.param("id", userId)
			.param("limit", PersonDetail.FUNNEL_LIMIT)
			.query((rs, n) -> new FunnelEvent(day(rs, "day"), rs.getString("event"), rs.getString("detail"),
					instant(rs, "created_at")))
			.list();
	}

	public List<Order> orders(long userId) {
		return jdbc.sql("""
				select code, plan_code, amount_vnd, status, created_at, confirmed_at, cancelled_at
				from payment_order where user_id = :id order by id desc limit :limit
				""")
			.param("id", userId)
			.param("limit", PersonDetail.ORDERS_LIMIT)
			.query((rs, n) -> new Order(rs.getString("code"), rs.getString("plan_code"), rs.getInt("amount_vnd"),
					rs.getString("status"), instant(rs, "created_at"), instant(rs, "confirmed_at"),
					instant(rs, "cancelled_at")))
			.list();
	}

	public List<ProRequest> requests(long userId) {
		return jdbc.sql("""
				select id, status, created_at, decided_at from pro_request where user_id = :id
				order by created_at desc limit :limit
				""")
			.param("id", userId)
			.param("limit", PersonDetail.REQUESTS_LIMIT)
			.query((rs, n) -> new ProRequest(rs.getLong("id"), rs.getString("status"), instant(rs, "created_at"),
					instant(rs, "decided_at")))
			.list();
	}

	/**
	 * Every Pro period of the account, live or past, newest start first. Revoked rows fall outside the partial
	 * entitlement_user_ix, so this filters the (small: one row per grant) table by user, like payment_order.
	 */
	public List<Grant> entitlements(long userId) {
		return jdbc.sql("""
				select e.id, e.source, e.starts_at, e.expires_at, e.note, e.revoked_at, e.order_id, e.plan,
				       e.revoked_at is null and e.starts_at <= now() and (e.expires_at is null or e.expires_at > now()) as active,
				       g.id as granted_by_id, g.name as granted_by_name, g.email as granted_by_email
				from entitlement e left join app_user g on g.id = e.granted_by
				where e.user_id = :id
				order by e.starts_at desc, e.id desc limit :limit
				""")
			.param("id", userId)
			.param("limit", PersonDetail.ENTITLEMENTS_LIMIT)
			.query((rs, n) -> {
				long grantedBy = rs.getLong("granted_by_id");
				Inviter granter = rs.wasNull() ? null
						: new Inviter(grantedBy, rs.getString("granted_by_name"), rs.getString("granted_by_email"));
				long orderId = rs.getLong("order_id");
				return new Grant(rs.getLong("id"), rs.getString("source"), instant(rs, "starts_at"),
						instant(rs, "expires_at"), rs.getBoolean("active"), instant(rs, "revoked_at"), granter,
						rs.getString("note"), rs.wasNull() ? null : orderId, rs.getString("plan"));
			})
			.list();
	}

	public Referral referral(long userId) {
		record InvitedBy(Inviter inviter, String status) {
		}
		InvitedBy invitedBy = jdbc.sql("""
				select r.status, i.id, i.name, i.email from referral r join app_user i on i.id = r.referrer_id
				where r.referred_user_id = :id
				""")
			.param("id", userId)
			.query((rs, n) -> new InvitedBy(new Inviter(rs.getLong("id"), rs.getString("name"), rs.getString("email")),
					rs.getString("status")))
			.optional()
			.orElse(null);
		int[] made = jdbc.sql("""
				select count(*)::int as total, count(*) filter (where status = 'REWARDED')::int as rewarded
				from referral where referrer_id = :id
				""")
			.param("id", userId)
			.query((rs, n) -> new int[] { rs.getInt("total"), rs.getInt("rewarded") })
			.single();
		return new Referral(invitedBy == null ? null : invitedBy.inviter(),
				invitedBy == null ? null : invitedBy.status(), made[0], made[1]);
	}

	/**
	 * One row per Vietnam day of the last {@link PersonDetail#ACTIVITY_DAYS} days (oldest first): Store day logs
	 * (cards + topics + code + interviews), Pro answer views, trial uses, exercises last run and funnel events. Each
	 * source reads only that window through its user-keyed index.
	 */
	public List<ActiveDay> activity(long userId) {
		String from = "(" + TODAY + " - " + (PersonDetail.ACTIVITY_DAYS - 1) + ")";
		String log = "coalesce(" + number("d.value->'cards'") + ", 0) + coalesce(" + number("d.value->'topics'")
				+ ", 0) + coalesce(" + number("d.value->'code'") + ", 0) + coalesce(" + number("d.value->'interviews'")
				+ ", 0)";
		// Days are compared as 'YYYY-MM-DD' text: a malformed Store key then matches nothing instead of failing.
		String key = "to_char(%s, 'YYYY-MM-DD')";
		String sql = "with hits as ("
				+ " select " + key.formatted("day") + " as k, 1 as n from question_view where user_id = :id"
				+ " and first_at >= now() - interval '15 days' and day >= " + from
				+ " union all select " + key.formatted("day") + ", 1 from pro_trial_use where user_id = :id and day >= " + from
				+ " union all select " + key.formatted("last_at at time zone 'Asia/Ho_Chi_Minh'") + ", 1 from code_progress"
				+ " where user_id = :id and last_at >= now() - interval '15 days'"
				+ " union all select " + key.formatted("day") + ", 1 from funnel_event where day >= " + from
				+ " and user_id = :id"
				+ " union all select d.key, (" + log + ")::int"
				+ " from user_progress up cross join jsonb_each(" + object("up.data->'days'") + ") d"
				+ " where up.user_id = :id and d.key >= " + key.formatted(from) + " and jsonb_typeof(d.value) = 'object'"
				+ ") select g.day::date as day, coalesce(sum(h.n), 0)::int as n"
				+ " from generate_series(" + from + ", " + TODAY + ", interval '1 day') g(day)"
				+ " left join hits h on h.k = " + key.formatted("g.day") + " group by g.day order by g.day";
		return jdbc.sql(sql)
			.param("id", userId)
			.query((rs, n) -> new ActiveDay(day(rs, "day"), rs.getInt("n")))
			.list();
	}

	private static Instant instant(ResultSet rs, String column) throws SQLException {
		Timestamp value = rs.getTimestamp(column);
		return value == null ? null : value.toInstant();
	}

	private static LocalDate day(ResultSet rs, String column) throws SQLException {
		Date value = rs.getDate(column);
		return value == null ? null : value.toLocalDate();
	}

}
