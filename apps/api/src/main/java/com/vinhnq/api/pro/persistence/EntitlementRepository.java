package com.vinhnq.api.pro.persistence;

import com.vinhnq.api.pro.domain.AdminMember;
import com.vinhnq.api.pro.domain.Entitlement;
import com.vinhnq.api.pro.domain.EntitlementSource;
import com.vinhnq.api.pro.domain.MaxQuestions;
import com.vinhnq.api.pro.domain.PaidMax;
import com.vinhnq.api.pro.domain.PlanTier;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** Entitlements; every per-user read uses {@code entitlement_user_ix}. */
@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class EntitlementRepository {

	/** Per-user advisory lock namespace (comments 0x0C0C, contributions 0x0C0B). */
	private static final long LOCK_NAMESPACE = 0x0C0D_0000_0000_0000L;

	private static final String COLUMNS = "x.id, x.user_id, x.source, x.starts_at, x.expires_at, x.granted_by, x.note, x.order_id, x.created_at, x.revoked_at, x.plan";

	private final JdbcClient jdbc;

	/** Serializes Pro changes, view counting and orders of one user across API instances (ends at commit). */
	public void lockUser(long userId) {
		jdbc.sql("select pg_advisory_xact_lock(:key)").param("key", LOCK_NAMESPACE | userId).query((rs, n) -> 1).list();
	}

	public long insert(long userId, EntitlementSource source, Instant startsAt, Instant expiresAt, Long grantedBy,
			String note, Long orderId) {
		return insert(userId, PlanTier.PRO, source, startsAt, expiresAt, grantedBy, note, orderId);
	}

	public long insert(long userId, PlanTier plan, EntitlementSource source, Instant startsAt, Instant expiresAt,
			Long grantedBy, String note, Long orderId) {
		return jdbc.sql("""
				insert into entitlement (user_id, plan, source, starts_at, expires_at, granted_by, note, order_id)
				values (:userId, :plan, :source, :startsAt, cast(:expiresAt as timestamptz), cast(:grantedBy as bigint), cast(:note as varchar), cast(:orderId as bigint))
				returning id
				""")
			.param("plan", plan.name())
			.param("userId", userId)
			.param("source", source.name())
			.param("startsAt", Rows.ts(startsAt))
			.param("expiresAt", Rows.ts(expiresAt))
			.param("grantedBy", grantedBy)
			.param("note", note)
			.param("orderId", orderId)
			.query(Long.class)
			.single();
	}

	/** Not revoked and not yet ended (current or future), soonest start first. */
	public List<Entitlement> liveFor(long userId, Instant now) {
		return jdbc.sql("select " + COLUMNS + " from entitlement x where x.user_id = :userId and x.revoked_at is null"
				+ " and (x.expires_at is null or x.expires_at > :now) order by x.starts_at, x.id")
			.param("userId", userId)
			.param("now", Rows.ts(now))
			.query(EntitlementRepository::entitlement)
			.list();
	}

	public Optional<Entitlement> findByOrder(long orderId) {
		return jdbc.sql("select " + COLUMNS + " from entitlement x where x.order_id = :orderId")
			.param("orderId", orderId)
			.query(EntitlementRepository::entitlement)
			.optional();
	}

	/** @return how many live entitlements were revoked */
	public int revokeLive(long userId, Instant now, Long by, String reason) {
		return jdbc.sql("""
				update entitlement set revoked_at = :now, revoked_by = cast(:by as bigint), revoke_reason = cast(:reason as varchar)
				where user_id = :userId and revoked_at is null and (expires_at is null or expires_at > :now)
				""")
			.param("now", Rows.ts(now))
			.param("by", by)
			.param("reason", reason)
			.param("userId", userId)
			.update();
	}

	/** Revokes one entitlement if not revoked yet; @return whether it was revoked now. */
	public boolean revokeOne(long id, Instant now, Long by, String reason) {
		return jdbc.sql("""
				update entitlement set revoked_at = :now, revoked_by = cast(:by as bigint), revoke_reason = cast(:reason as varchar)
				where id = :id and revoked_at is null
				""")
			.param("now", Rows.ts(now))
			.param("by", by)
			.param("reason", reason)
			.param("id", id)
			.update() == 1;
	}

	/** Revokes the live Pro entitlements that have an end date (a lifetime Pro grant replaces them; Max stays). */
	public int revokeTimeLimited(long userId, Instant now, Long by, String reason) {
		return jdbc.sql("""
				update entitlement set revoked_at = :now, revoked_by = cast(:by as bigint), revoke_reason = cast(:reason as varchar)
				where user_id = :userId and plan = 'PRO' and revoked_at is null and expires_at is not null and expires_at > :now
				""")
			.param("now", Rows.ts(now))
			.param("by", by)
			.param("reason", reason)
			.param("userId", userId)
			.update();
	}

	/**
	 * Moves one Pro row for a Max grant ({@code maxId}) and logs the move in entitlement_shift (old and new period),
	 * so every end date stays explainable. The member was never told about the new end, so a "Pro is ending" mail already
	 * sent for the old one does not count.
	 */
	public void shift(Entitlement row, Instant newStartsAt, Instant newExpiresAt, long maxId) {
		jdbc.sql("""
				insert into entitlement_shift (entitlement_id, max_id, shift_seconds, old_starts_at, old_expires_at,
				                               new_starts_at, new_expires_at)
				values (:id, :maxId, :seconds, :oldStart, :oldEnd, :newStart, :newEnd)
				""")
			.param("id", row.id())
			.param("maxId", maxId)
			.param("seconds", java.time.Duration.between(row.expiresAt(), newExpiresAt).toSeconds())
			.param("oldStart", Rows.ts(row.startsAt()))
			.param("oldEnd", Rows.ts(row.expiresAt()))
			.param("newStart", Rows.ts(newStartsAt))
			.param("newEnd", Rows.ts(newExpiresAt))
			.update();
		jdbc.sql("update entitlement set starts_at = :start, expires_at = :end, expiry_notified_at = null where id = :id")
			.param("start", Rows.ts(newStartsAt))
			.param("end", Rows.ts(newExpiresAt))
			.param("id", row.id())
			.update();
	}

	/**
	 * A confirmed order that included Pro (combo too), placed before {@code cutoff}, whose grant no admin revoked. A
	 * grant that lifetime Pro replaced ({@link MaxQuestions#REPLACED_BY_LIFETIME}) lives on in that lifetime Pro: it
	 * counts until the lifetime Pro itself is revoked.
	 */
	public boolean hasProOrderedBefore(long userId, Instant cutoff) {
		return jdbc.sql("""
				select exists (
				  select 1 from entitlement x join payment_order o on o.id = x.order_id
				  where x.user_id = :userId and x.plan = 'PRO' and x.source = 'PAYMENT'
				    and o.user_id = :userId and o.status = 'CONFIRMED' and o.created_at < :cutoff
				    and (x.revoked_at is null
				         or (x.revoke_reason like :replaced
				             and exists (select 1 from entitlement l where l.user_id = :userId and l.plan = 'PRO'
				                           and l.source = 'PAYMENT' and l.expires_at is null and l.revoked_at is null)))
				)
				""")
			.param("userId", userId)
			.param("cutoff", Rows.ts(cutoff))
			.param("replaced", MaxQuestions.REPLACED_BY_LIFETIME + "%")
			.query(Boolean.class)
			.single();
	}

	/**
	 * Max periods this member paid for that have not ended (running or still to come), soonest first, with the plan each
	 * was bought as. Gifts, prizes and admin grants have no paid order, so they never appear here.
	 */
	public List<PaidMax> paidMax(long userId, Instant now) {
		return jdbc.sql("""
				select o.plan_code, x.starts_at, x.expires_at from entitlement x
				join payment_order o on o.id = x.order_id and o.user_id = x.user_id and o.status = 'CONFIRMED'
				where x.user_id = :userId and x.plan = 'MAX' and x.source = 'PAYMENT' and x.revoked_at is null
				  and x.expires_at > :now
				order by x.starts_at, x.id
				""")
			.param("userId", userId)
			.param("now", Rows.ts(now))
			.query((rs, n) -> new PaidMax(rs.getString("plan_code"), Rows.instant(rs, "starts_at"),
					Rows.instant(rs, "expires_at")))
			.list();
	}

	/** Every entitlement of the user (live or past), newest start first: the admin timeline. */
	public List<Entitlement> allFor(long userId, int limit) {
		return jdbc.sql("select " + COLUMNS + " from entitlement x where x.user_id = :userId"
				+ " order by x.starts_at desc, x.id desc limit :limit")
			.param("userId", userId)
			.param("limit", limit)
			.query(EntitlementRepository::entitlement)
			.list();
	}

	/** How many times each of these rows was moved by a Max grant (frozen), by entitlement id. */
	public java.util.Map<Long, Integer> shiftCounts(List<Long> ids) {
		java.util.Map<Long, Integer> counts = new java.util.HashMap<>();
		if (ids.isEmpty()) {
			return counts;
		}
		jdbc.sql("select entitlement_id, count(*) as n from entitlement_shift where entitlement_id in (:ids)"
				+ " group by entitlement_id")
			.param("ids", ids)
			.query((org.springframework.jdbc.core.RowCallbackHandler) rs -> counts.put(rs.getLong("entitlement_id"),
					rs.getInt("n")));
		return counts;
	}

	/** Entitlements live now (one row per entitlement), newest first, optional email search. */
	public List<AdminMember> activePage(String q, Long before, Instant now, int limit) {
		return jdbc.sql("select " + COLUMNS + ", " + Rows.USER_COLUMNS + ", g.email as granted_email"
				+ " from entitlement x" + Rows.USER_JOIN + " left join app_user g on g.id = x.granted_by"
				+ " where x.revoked_at is null and x.starts_at <= :now and (x.expires_at is null or x.expires_at > :now)"
				+ " and (cast(:before as bigint) is null or x.id < cast(:before as bigint))"
				+ " and (cast(:q as varchar) is null or lower(u.email) like cast(:q as varchar))"
				+ " order by x.id desc limit :limit")
			.param("now", Rows.ts(now))
			.param("before", before)
			.param("q", Rows.like(q))
			.param("limit", limit)
			.query((rs, n) -> new AdminMember(entitlement(rs, n), Rows.user(rs), rs.getString("granted_email")))
			.list();
	}

	/**
	 * Live entitlements that end soon and whose holder was not told yet. Soon is 7 days for periods of 4 weeks and more;
	 * for shorter ones (gifts, trials) about 2 days, never more than half the period, so a 7-day gift is not announced
	 * as ending on the day it starts.
	 */
	public List<Entitlement> endingSoon(Instant now, int limit) {
		return jdbc.sql("select " + COLUMNS + " from entitlement x where x.revoked_at is null"
				+ " and x.expiry_notified_at is null and x.expires_at > :now"
				+ " and x.expires_at <= cast(:now as timestamptz) + case when x.expires_at - x.starts_at >= interval '28 days'"
				+ " then interval '7 days' else least(interval '60 hours', (x.expires_at - x.starts_at) / 2) end"
				+ " order by x.expires_at limit :limit")
			.param("now", Rows.ts(now))
			.param("limit", limit)
			.query(EntitlementRepository::entitlement)
			.list();
	}

	public boolean markNotified(long id, Instant at) {
		return jdbc.sql("update entitlement set expiry_notified_at = :at where id = :id and expiry_notified_at is null")
			.param("at", Rows.ts(at))
			.param("id", id)
			.update() == 1;
	}

	static Entitlement entitlement(ResultSet rs, int n) throws SQLException {
		return new Entitlement(rs.getLong("id"), rs.getLong("user_id"), EntitlementSource.valueOf(rs.getString("source")),
				Rows.instant(rs, "starts_at"), Rows.instant(rs, "expires_at"), Rows.nullableLong(rs, "granted_by"),
				rs.getString("note"), Rows.nullableLong(rs, "order_id"), Rows.instant(rs, "created_at"),
				Rows.instant(rs, "revoked_at"), PlanTier.of(rs.getString("plan")));
	}

}
