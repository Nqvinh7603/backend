package com.vinhnq.api.referral.persistence;

import com.vinhnq.api.referral.domain.AdminReferral;
import com.vinhnq.api.referral.domain.Learning;
import com.vinhnq.api.referral.domain.ReferralFilter;
import com.vinhnq.api.referral.domain.ReferralOverview;
import com.vinhnq.api.referral.domain.ReferralStats;
import com.vinhnq.api.referral.domain.ReferralStatus;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** referral_code and referral (V19). Months are Asia/Ho_Chi_Minh calendar months. */
@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class ReferralRepository {

	/** Per-referrer advisory lock namespace (entitlements 0x0C0D, comments 0x0C0C, contributions 0x0C0B). */
	private static final long LOCK_NAMESPACE = 0x0C0E_0000_0000_0000L;

	private static final String MONTH_START = "(date_trunc('month', now() at time zone 'Asia/Ho_Chi_Minh') at time zone 'Asia/Ho_Chi_Minh')";

	private final JdbcClient jdbc;

	/** A referral waiting for its friend to verify and study; {@code verifiedAt} null until verified. */
	public record Pending(long id, long referrerId, long referredUserId, Instant createdAt, Instant verifiedAt) {
	}

	/** A page entry of pending referrals. */
	public record PendingRef(long id, long referredUserId) {
	}

	public Optional<String> codeOf(long userId) {
		return jdbc.sql("select code from referral_code where user_id = :userId")
			.param("userId", userId)
			.query(String.class)
			.optional();
	}

	/** @return false when the user already has a code or the code is taken (either unique constraint) */
	public boolean insertCode(long userId, String code) {
		return jdbc.sql("insert into referral_code (user_id, code) values (:userId, :code) on conflict do nothing")
			.param("userId", userId)
			.param("code", code)
			.update() == 1;
	}

	public Optional<Long> ownerOf(String code) {
		return jdbc.sql("select user_id from referral_code where code = :code")
			.param("code", code)
			.query(Long.class)
			.optional();
	}

	/** One referral per referred account, ever. @return true when this call stored it */
	public boolean insert(long referrerId, long referredUserId, ReferralStatus status, String reason) {
		return jdbc.sql("""
				insert into referral (referrer_id, referred_user_id, status, reason)
				values (:referrerId, :referredUserId, :status, cast(:reason as varchar))
				on conflict (referred_user_id) do nothing
				""")
			.param("referrerId", referrerId)
			.param("referredUserId", referredUserId)
			.param("status", status.name())
			.param("reason", reason)
			.update() == 1;
	}

	/** Locks the pending referral of this account until commit (a replayed event waits, then finds nothing). */
	public Optional<Pending> lockPending(long referredUserId) {
		return jdbc.sql("""
				select id, referrer_id, referred_user_id, created_at, verified_at from referral
				where referred_user_id = :userId and status = 'PENDING' for update
				""")
			.param("userId", referredUserId)
			.query((rs, n) -> new Pending(rs.getLong("id"), rs.getLong("referrer_id"), rs.getLong("referred_user_id"),
					rs.getTimestamp("created_at").toInstant(),
					rs.getTimestamp("verified_at") == null ? null : rs.getTimestamp("verified_at").toInstant()))
			.optional();
	}

	/** Referred accounts with a pending referral after {@code afterId}, by referral id (keyset page for the job). */
	public List<PendingRef> pendingAfter(long afterId, int limit) {
		return jdbc.sql("""
				select id, referred_user_id from referral where status = 'PENDING' and id > :afterId
				order by id limit :limit
				""")
			.param("afterId", afterId)
			.param("limit", limit)
			.query((rs, n) -> new PendingRef(rs.getLong("id"), rs.getLong("referred_user_id")))
			.list();
	}

	/** The referred account is verified (first time only). */
	public void markVerified(long referredUserId) {
		jdbc.sql("""
				update referral set verified_at = now()
				where referred_user_id = :userId and status = 'PENDING' and verified_at is null
				""")
			.param("userId", referredUserId)
			.update();
	}

	/** Serializes the cap checks of one referrer across API instances (ends at commit). */
	public void lockReferrer(long referrerId) {
		jdbc.sql("select pg_advisory_xact_lock(:key)")
			.param("key", LOCK_NAMESPACE | referrerId)
			.query((rs, n) -> 1)
			.list();
	}

	public void markRewarded(long id, int referrerDays, int referredDays, String reason) {
		jdbc.sql("""
				update referral set status = 'REWARDED', rewarded_at = now(), referrer_days = :referrerDays,
				       referred_days = :referredDays, reason = cast(:reason as varchar)
				where id = :id and status = 'PENDING'
				""")
			.param("id", id)
			.param("referrerDays", referrerDays)
			.param("referredDays", referredDays)
			.param("reason", reason)
			.update();
	}

	public void markExpired(long id, String reason) {
		jdbc.sql("update referral set status = 'EXPIRED', reason = :reason where id = :id and status = 'PENDING'")
			.param("id", id)
			.param("reason", reason)
			.update();
	}

	/** @return false when the referral is no longer PENDING */
	public boolean markBlocked(long id, String reason) {
		return jdbc.sql("update referral set status = 'BLOCKED', reason = :reason where id = :id and status = 'PENDING'")
			.param("id", id)
			.param("reason", reason)
			.update() == 1;
	}

	/**
	 * What a member studied between {@code from} and {@code to}, counted only from rows the API itself writes with
	 * its own clock (never from the synced progress document a client can rewrite): full Pro answers opened
	 * (question_view), Pro trial opens of answers, exercises and posts (pro_trial_use, the mock session itself
	 * excluded), questions read for ~10 s on the question page, free or Pro (question_read), finished code runs
	 * (code_job) and daily challenges tried (daily_challenge_done). Items are distinct per kind (question / exercise /
	 * post / challenge): a question both read and opened counts once. Days are Vietnam calendar days of the events.
	 */
	public Learning serverLearning(long userId, Instant from, Instant to) {
		return jdbc.sql("""
				with ev as (
				  select 'q:' || question as item, first_at as at from question_view
				  where user_id = :u and first_at >= :from and first_at <= :to
				  union all
				  select 'q:' || question, first_at from question_read
				  where user_id = :u and first_at >= :from and first_at <= :to
				  union all
				  select (case kind when 'CODE' then 'x:' when 'POST' then 'p:' else 'q:' end) || item, first_at
				  from pro_trial_use where user_id = :u and kind <> 'MOCK' and first_at >= :from and first_at <= :to
				  union all
				  select 'x:' || exercise, created_at from code_job
				  where user_id = :u and status = 'DONE' and created_at >= :from and created_at <= :to
				  union all
				  select 'c:' || d.item, c.at from daily_challenge_done c join daily_challenge d on d.day = c.day
				  where c.user_id = :u and c.at >= :from and c.at <= :to
				)
				select count(distinct item) as items,
				       count(distinct cast(at at time zone 'Asia/Ho_Chi_Minh' as date)) as days
				from ev
				""")
			.param("u", userId)
			.param("from", Timestamp.from(from))
			.param("to", Timestamp.from(to))
			.query((rs, n) -> new Learning(rs.getInt("items"), rs.getInt("days")))
			.single();
	}

	/** A referral row an admin acts on, locked until commit. */
	public record Locked(long id, long referrerId, long referredUserId, ReferralStatus status, String reason,
			Instant createdAt) {
	}

	public Optional<Locked> lockById(long id) {
		return jdbc.sql("""
				select id, referrer_id, referred_user_id, status, reason, created_at from referral where id = :id for update
				""")
			.param("id", id)
			.query((rs, n) -> new Locked(rs.getLong("id"), rs.getLong("referrer_id"), rs.getLong("referred_user_id"),
					ReferralStatus.valueOf(rs.getString("status")), rs.getString("reason"),
					rs.getTimestamp("created_at").toInstant()))
			.optional();
	}

	/** An admin pays a BLOCKED or EXPIRED referral: the reason stays, who and when is kept. */
	public boolean markApproved(long id, int referrerDays, int referredDays, long approvedBy) {
		return jdbc.sql("""
				update referral set status = 'REWARDED', rewarded_at = now(), referrer_days = :referrerDays,
				       referred_days = :referredDays, approved_by = :approvedBy, approved_at = now()
				where id = :id and status in ('BLOCKED', 'EXPIRED')
				""")
			.param("id", id)
			.param("referrerDays", referrerDays)
			.param("referredDays", referredDays)
			.param("approvedBy", approvedBy)
			.update() == 1;
	}

	private static final String ADMIN_SELECT = """
			select r.id, r.status, r.reason, r.created_at, r.verified_at, r.rewarded_at, r.referrer_days, r.referred_days,
			       r.approved_at, coalesce(nullif(a.name, ''), a.email) as approved_by_name,
			       ru.id as ru_id, ru.email as ru_email, ru.name as ru_name, ru.avatar_url as ru_avatar, rr.rank as ru_rank,
			       fu.id as fu_id, fu.email as fu_email, fu.name as fu_name, fu.avatar_url as fu_avatar, fr.rank as fu_rank,
			       (fu.google_sub is not null or exists (select 1 from password_credential c
			          where c.user_id = fu.id and c.verified_at is not null)
			        or exists (select 1 from user_identity ui where ui.user_id = fu.id and ui.email_verified)) as friend_verified
			from referral r
			join app_user ru on ru.id = r.referrer_id join role rr on rr.id = ru.role_id
			join app_user fu on fu.id = r.referred_user_id join role fr on fr.id = fu.role_id
			left join app_user a on a.id = r.approved_by
			""";

	/**
	 * The admin review list, newest first (id grows with created_at and breaks ties), one numbered page. {@code like}
	 * matches the name or email of either side (lower-case "contains" pattern, or null). Evidence is filled in by the
	 * caller. {@link #adminCount} uses the same filter.
	 */
	public List<AdminReferral> adminPage(ReferralFilter filter, String like, long offset, int limit) {
		return jdbc.sql(ADMIN_SELECT + adminWhere(filter) + " order by r.id desc offset :offset limit :limit")
			.param("q", like)
			.param("offset", offset)
			.param("limit", limit)
			.query((rs, n) -> adminRow(rs))
			.list();
	}

	public long adminCount(ReferralFilter filter, String like) {
		return jdbc.sql("""
				select count(*) from referral r
				join app_user ru on ru.id = r.referrer_id
				join app_user fu on fu.id = r.referred_user_id
				""" + adminWhere(filter)).param("q", like).query(Long.class).single();
	}

	private static String adminWhere(ReferralFilter filter) {
		String status = switch (filter) {
			case ALL -> "true";
			case REVIEW -> "(r.status = 'BLOCKED' or (r.status = 'PENDING' and r.created_at < now() - make_interval(days => "
					+ ReferralFilter.STALE_PENDING_DAYS + ")))";
			default -> "r.status = '" + filter.name() + "'";
		};
		return """
				where %s
				  and (cast(:q as varchar) is null or lower(ru.email) like cast(:q as varchar)
				       or lower(coalesce(ru.name, '')) like cast(:q as varchar)
				       or lower(fu.email) like cast(:q as varchar) or lower(coalesce(fu.name, '')) like cast(:q as varchar))
				""".formatted(status);
	}

	public Optional<AdminReferral> adminOne(long id) {
		return jdbc.sql(ADMIN_SELECT + " where r.id = :id").param("id", id).query((rs, n) -> adminRow(rs)).optional();
	}

	private static AdminReferral adminRow(java.sql.ResultSet rs) throws java.sql.SQLException {
		return new AdminReferral(rs.getLong("id"),
				new AdminReferral.Party(rs.getLong("ru_id"), rs.getString("ru_email"), rs.getString("ru_name"),
						rs.getString("ru_avatar"), rs.getInt("ru_rank")),
				new AdminReferral.Party(rs.getLong("fu_id"), rs.getString("fu_email"), rs.getString("fu_name"),
						rs.getString("fu_avatar"), rs.getInt("fu_rank")),
				ReferralStatus.valueOf(rs.getString("status")), rs.getString("reason"), instant(rs, "created_at"),
				instant(rs, "verified_at"), instant(rs, "rewarded_at"), rs.getInt("referrer_days"),
				rs.getInt("referred_days"), instant(rs, "approved_at"), rs.getString("approved_by_name"),
				rs.getBoolean("friend_verified"), Learning.NONE);
	}

	private static Instant instant(java.sql.ResultSet rs, String column) throws java.sql.SQLException {
		Timestamp value = rs.getTimestamp(column);
		return value == null ? null : value.toInstant();
	}

	public ReferralStats statsOf(long referrerId) {
		return jdbc.sql("""
				select count(*) filter (where status = 'REWARDED') as joined,
				       count(*) filter (where status = 'PENDING') as pending,
				       coalesce(sum(referrer_days), 0) as days_earned,
				       count(*) filter (where status = 'REWARDED' and rewarded_at >= %1$s) as rewards_month
				from referral where referrer_id = :referrerId
				""".formatted(MONTH_START))
			.param("referrerId", referrerId)
			.query((rs, n) -> new ReferralStats(rs.getLong("joined"), rs.getLong("pending"), rs.getLong("days_earned"),
					rs.getLong("rewards_month")))
			.single();
	}

	public ReferralOverview overview(int top) {
		record Totals(long rewarded, long days, long pending) {
		}
		Totals totals = jdbc.sql("""
				select (select count(*) from referral where status = 'REWARDED' and rewarded_at >= %1$s) as rewarded,
				       (select coalesce(sum(referrer_days), 0) from referral
				          where status = 'REWARDED' and rewarded_at >= %1$s) as days,
				       (select count(*) from referral where status = 'PENDING') as pending
				""".formatted(MONTH_START))
			.query((rs, n) -> new Totals(rs.getLong("rewarded"), rs.getLong("days"), rs.getLong("pending")))
			.single();
		List<ReferralOverview.TopReferrer> leaders = jdbc.sql("""
				select r.referrer_id, u.name, u.email, count(*) as rewarded
				from referral r join app_user u on u.id = r.referrer_id
				where r.status = 'REWARDED' and r.rewarded_at >= %1$s
				group by r.referrer_id, u.name, u.email
				order by rewarded desc, r.referrer_id limit :top
				""".formatted(MONTH_START))
			.param("top", top)
			.query((rs, n) -> new ReferralOverview.TopReferrer(rs.getLong("referrer_id"), rs.getString("name"),
					rs.getString("email"), rs.getLong("rewarded")))
			.list();
		return new ReferralOverview(totals.rewarded(), totals.days(), totals.pending(), leaders);
	}

}
