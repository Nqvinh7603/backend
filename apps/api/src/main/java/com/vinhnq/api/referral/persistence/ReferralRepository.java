package com.vinhnq.api.referral.persistence;

import com.vinhnq.api.referral.domain.Learning;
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

	public void markBlocked(long id, String reason) {
		jdbc.sql("update referral set status = 'BLOCKED', reason = :reason where id = :id and status = 'PENDING'")
			.param("id", id)
			.param("reason", reason)
			.update();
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
