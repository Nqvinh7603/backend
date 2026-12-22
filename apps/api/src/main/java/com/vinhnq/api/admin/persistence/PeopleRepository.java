package com.vinhnq.api.admin.persistence;

import com.vinhnq.api.admin.domain.PeopleCounts;
import com.vinhnq.api.admin.domain.PeopleQuery;
import com.vinhnq.api.admin.domain.Person;
import java.sql.Date;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/**
 * The admin people table: app_user joined with role, live entitlements, signup_source and profile_stats in one
 * statement per page (no N+1), plus one statement for the tab counts. Reads the tables directly, like
 * {@link SummaryRepository}, so the admin module depends on no other module.
 */
@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class PeopleRepository {

	/**
	 * Live entitlements of one user (not revoked, not over). Stacked payment periods count: Pro ends at the last
	 * end, or never when one period has no end. {@code current_id} is the period running today, which names the
	 * source. {@code paid}: one live period is a PAYMENT; {@code primary_source}: the highest-ranked source among the
	 * live periods, ranked paid (PAYMENT) > gifted (MANUAL, INVITE) > earned (REFERRAL, CONTRIBUTION) > other, so a paying member with an admin extension still reads as paid.
	 * {@code tier}: plan of the period running today (Pro left over is shifted behind a running Max, so the running
	 * period of a Max member is the Max one); {@code tier_expires_at}: end of that tier's live periods. {@code granted} /
	 * {@code earned}: a live MANUAL or INVITE / REFERRAL or CONTRIBUTION period ({@link #SOURCE_FILTER}). Rides
	 * entitlement_user_ix.
	 */
	static final String LIVE_PRO = """
			left join lateral (
			  select bool_or(e.starts_at <= now()) as active,
			         case when bool_or(e.expires_at is null) then null else max(e.expires_at) end as expires_at,
			         (array_agg(e.id order by e.starts_at desc) filter (where e.starts_at <= now()))[1] as current_id,
			         coalesce(bool_or(e.source = 'PAYMENT'), false) as paid,
			         (array_agg(e.source order by
			            case e.source when 'PAYMENT' then 0 when 'MANUAL' then 1 when 'INVITE' then 1
			                          when 'REFERRAL' then 2 when 'CONTRIBUTION' then 2 else 3 end,
			            e.starts_at desc))[1] as primary_source,
			         (array_agg(e.plan order by e.starts_at desc) filter (where e.starts_at <= now()))[1] as tier,
			         coalesce(bool_or(e.source in ('MANUAL', 'INVITE')), false) as granted,
			         coalesce(bool_or(e.source in ('REFERRAL', 'CONTRIBUTION')), false) as earned,
			         coalesce(bool_or(e.plan = 'MAX' and e.starts_at <= now()), false) as max_running
			  from entitlement e
			  where e.user_id = u.id and e.revoked_at is null and (e.expires_at is null or e.expires_at > now())
			) p on true
			""";

	/** End of the live periods of the running tier ({@code p.tier}), null = one has no end; needs {@link #LIVE_PRO}. */
	static final String TIER_EXPIRES = """
			(select case when bool_or(t.expires_at is null) then null else max(t.expires_at) end
			 from entitlement t
			 where t.user_id = u.id and t.plan = p.tier and t.revoked_at is null
			   and (t.expires_at is null or t.expires_at > now()))""";

	/** Notebooks owned ({@code notebook_entitlement}, primary key user_id + notebook). */
	static final String NOTEBOOKS = "(select count(*) from notebook_entitlement n where n.user_id = u.id)";

	/**
	 * The second token of the plan cell ({@code proKind} on the web): PAID beats everything, then a grant (admin, invite)
	 * or a gift code reads as gifted, and only referral / contribution periods read as earned.
	 */
	static final String SOURCE_FILTER_EARNED = "coalesce(p.active, false) and not p.paid and not p.granted and p.earned";

	/** Where the Pro running today came from; needs {@code ce} = the current entitlement (p.current_id). */
	static final String PRO_SOURCE = """
			case when ce.source = 'MANUAL' and exists (
			       select 1 from pro_request pr
			       where pr.user_id = u.id and pr.status = 'APPROVED'
			         and pr.decided_at between ce.created_at - interval '1 minute' and ce.created_at + interval '1 minute')
			     then 'REQUEST' else ce.source end as pro_source
			""";

	/** Online = a heartbeat in the last 2 minutes (PresenceService.ONLINE_WINDOW); needs {@code up} = user_presence. */
	static final String ONLINE = "coalesce(up.last_seen_at > now() - interval '2 minutes', false)";

	/** Latest of heartbeat, sign-in and study day (a Vietnam date); needs {@code up} and {@code ps}. */
	private static final String LAST_ACTIVE = """
			greatest(up.last_seen_at, u.last_login_at,
			         ps.last_active_day::timestamp at time zone 'Asia/Ho_Chi_Minh')""";

	private static final String FROM = "from app_user u join role r on r.id = u.role_id\n"
			+ "left join user_presence up on up.user_id = u.id\n" + LIVE_PRO;

	/**
	 * The same live-Pro columns the filters read ({@code active, expires_at, paid, granted, earned, max_running}) for EVERY user at once: one grouped
	 * pass over entitlement and a hash join, instead of {@link #LIVE_PRO}'s lateral lookup per user, which is right for
	 * a 25-row page but not for counting all members (50k members: 48 ms → 15 ms, SqlPlanBench). A user without a live
	 * period has no row (p.* null), which every filter already treats as "not Pro".
	 */
	private static final String COUNTS_FROM = "from app_user u join role r on r.id = u.role_id\n"
			+ "left join user_presence up on up.user_id = u.id\n" + """
			left join (
			  select e.user_id, bool_or(e.starts_at <= now()) as active,
			         case when bool_or(e.expires_at is null) then null else max(e.expires_at) end as expires_at,
			         coalesce(bool_or(e.source = 'PAYMENT'), false) as paid,
			         coalesce(bool_or(e.source in ('MANUAL', 'INVITE')), false) as granted,
			         coalesce(bool_or(e.source in ('REFERRAL', 'CONTRIBUTION')), false) as earned,
			         coalesce(bool_or(e.plan = 'MAX' and e.starts_at <= now()), false) as max_running
			  from entitlement e
			  where e.revoked_at is null and (e.expires_at is null or e.expires_at > now())
			  group by e.user_id
			) p on p.user_id = u.id
			""";

	private final JdbcClient jdbc;

	public List<Person> page(PeopleQuery query, int limit) {
		Map<String, Object> params = new HashMap<>();
		StringBuilder where = new StringBuilder(search(query.search(), params));
		where.append(switch (query.filter()) {
			case ALL -> "";
			case PRO -> " and p.active";
			case CONSENTED -> " and u.marketing_consent_at is not null";
			case ADMINS -> " and r.key <> 'MEMBER'";
		});
		if (query.afterId() != null) {
			where.append(" and u.id < :afterId");
			params.put("afterId", query.afterId());
		}
		params.put("limit", limit);
		params.put("offset", query.afterId() != null ? 0 : query.offset());
		// A Pro period granted while approving a request is MANUAL with the request decided in the same transaction.
		String sql = """
				select u.id, u.email, u.name, u.avatar_url, u.status, u.created_at, u.last_login_at, u.notify_new_posts,
				       u.marketing_consent_at, u.marketing_consent_source, u.marketing_opt_out_at,
				       r.key as role_key, r.id as role_id, r.name as role_name, r.rank as role_rank,
				       ss.source as signup_source, ps.last_active_day, coalesce(ps.questions_learned, 0) as learned,
				       coalesce(p.active, false) as pro_active, p.expires_at as pro_expires_at,
				       p.primary_source as pro_primary_source, p.paid as pro_paid, p.tier as pro_tier,
				       """ + TIER_EXPIRES + " as pro_tier_expires_at, " + NOTEBOOKS + " as notebooks,\n"
				+ "up.last_seen_at as presence_at, " + ONLINE + " as online,\n" + PRO_SOURCE + FROM + """
				left join entitlement ce on ce.id = p.current_id
				left join signup_source ss on ss.user_id = u.id
				left join profile_stats ps on ps.user_id = u.id
				where true""" + where + "\norder by " + orderBy(query) + """

				limit :limit offset :offset
				""";
		return jdbc.sql(sql).params(params).query(PeopleRepository::person).list();
	}

	private static String orderBy(PeopleQuery query) {
		if (query.sort() == null) {
			return query.search().online() ? "up.last_seen_at desc, u.id desc" : "u.id desc";
		}
		return switch (query.sort()) {
			case JOINED_DESC -> "u.created_at desc, u.id desc";
			case JOINED_ASC -> "u.created_at, u.id";
			case ACTIVE_DESC -> LAST_ACTIVE + " desc, u.id desc";
			case ACTIVE_ASC -> LAST_ACTIVE + ", u.id";
			case LEARNED_DESC -> "learned desc, u.id desc";
			case LEARNED_ASC -> "learned, u.id";
		};
	}

	public PeopleCounts counts(PeopleQuery.PeopleSearch search) {
		Map<String, Object> params = new HashMap<>();
		String sql = """
				select count(*) as all_count,
				       count(*) filter (where p.active) as pro_count,
				       count(*) filter (where u.marketing_consent_at is not null) as consented_count,
				       count(*) filter (where r.key <> 'MEMBER') as admins_count
				""" + COUNTS_FROM + "where true" + search(search, params);
		return jdbc.sql(sql)
			.params(params)
			.query((rs, n) -> new PeopleCounts(rs.getLong("all_count"), rs.getLong("pro_count"),
					rs.getLong("consented_count"), rs.getLong("admins_count")))
			.single();
	}

	/** Role and status filters, and the users list's pattern rules: case-insensitive substring, wildcards escaped. */
	private static String search(PeopleQuery.PeopleSearch search, Map<String, Object> params) {
		StringBuilder where = new StringBuilder();
		if (search.role() != null) {
			where.append(" and r.key = :role");
			params.put("role", search.role());
		}
		if (search.status() != null) {
			where.append(" and u.status = :status");
			params.put("status", search.status());
		}
		if (search.plan() != null) {
			where.append(switch (search.plan()) {
				case "PRO" -> " and coalesce(p.active, false)";
				case "MAX" -> " and coalesce(p.max_running, false)";
				case "PRO_TIER" -> " and coalesce(p.active, false) and not p.max_running";
				case "LIFETIME" -> " and coalesce(p.active, false) and p.expires_at is null";
				case "NOTEBOOK" -> " and " + NOTEBOOKS + " > 0";
				case "PAID" -> " and coalesce(p.active, false) and p.paid";
				case "GIFTED" -> " and coalesce(p.active, false) and not p.paid";
				default -> " and not coalesce(p.active, false)";
			});
		}
		if (search.source() != null) {
			where.append(switch (search.source()) {
				case "PAID" -> " and coalesce(p.active, false) and p.paid";
				case "EARNED" -> " and " + SOURCE_FILTER_EARNED;
				default -> " and coalesce(p.active, false) and not p.paid and not (" + SOURCE_FILTER_EARNED + ")";
			});
		}
		if (search.online()) {
			where.append(" and " + ONLINE);
		}
		if (search.consent() != null) {
			where.append(search.consent() ? " and u.marketing_consent_at is not null" : " and u.marketing_consent_at is null");
		}
		String query = search.query();
		if (query == null || query.isBlank()) {
			return where.toString();
		}
		String escaped = query.strip()
			.toLowerCase(Locale.ROOT)
			.replace("\\", "\\\\")
			.replace("%", "\\%")
			.replace("_", "\\_");
		params.put("pattern", "%" + escaped + "%");
		return where.append(" and (lower(u.email) like :pattern or lower(u.name) like :pattern)").toString();
	}

	private static Person person(ResultSet rs, int n) throws SQLException {
		Date lastActive = rs.getDate("last_active_day");
		Person.Pro pro = rs.getBoolean("pro_active")
				? new Person.Pro(rs.getString("pro_source"), instant(rs.getTimestamp("pro_expires_at")),
						rs.getString("pro_primary_source"), rs.getBoolean("pro_paid"),
						rs.getString("pro_tier") == null ? "PRO" : rs.getString("pro_tier"),
						instant(rs.getTimestamp("pro_tier_expires_at")))
				: null;
		return new Person(rs.getLong("id"), rs.getString("email"), rs.getString("name"), rs.getString("avatar_url"),
				rs.getString("role_key"), rs.getLong("role_id"), rs.getString("role_name"), rs.getInt("role_rank"),
				rs.getString("status"), instant(rs.getTimestamp("created_at")),
				instant(rs.getTimestamp("last_login_at")), lastActive == null ? null : lastActive.toLocalDate(),
				rs.getBoolean("notify_new_posts"), rs.getString("signup_source"), pro,
				instant(rs.getTimestamp("marketing_consent_at")), rs.getString("marketing_consent_source"),
				instant(rs.getTimestamp("marketing_opt_out_at")), rs.getInt("learned"),
				instant(rs.getTimestamp("presence_at")), rs.getBoolean("online"), rs.getInt("notebooks"));
	}

	private static Instant instant(Timestamp value) {
		return value == null ? null : value.toInstant();
	}

}
