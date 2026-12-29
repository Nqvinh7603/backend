package com.vinhnq.api.pro.persistence;

import com.vinhnq.api.pro.domain.PaymentOrder;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/**
 * Reminders for unpaid Pro orders ({@code order_reminder}, at most one per order, about an hour after the order was
 * created when the buyer saw the QR): who may get one, what was sent, and how many orders were paid
 * after one. Intent comes from the order itself (claimed) and from the checkout funnel ({@code funnel_event}, browser
 * events of the buyer) through {@link IntentSql}.
 */
@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class OrderReminderRepository {

	/** Rank of the built-in MEMBER role: accounts ranked above it (staff, owner) never get reminders. */
	public static final int MEMBER_RANK = 10;

	private static final String COLUMNS = "x.id, x.code, x.user_id, x.plan_code, x.amount_vnd, x.regular_vnd, x.months, x.promo, x.status, x.created_at, x.expires_at, x.claimed_at, x.confirmed_at, x.confirmed_by, x.cancelled_at, x.cancel_reason, x.provider_ref, x.voucher_code, x.bonus_months, x.days, x.tier, x.lifetime_discount, x.notebook, x.course, x.credit_vnd, x.credit_days, x.credit_entitlements, x.credit_order_id";

	private final JdbcClient jdbc;

	/**
	 * @param qrAt the earliest intent signal of this order (QR shown, a copied field, a checkout left at qr / copied /
	 * claimed, or the claim itself), within the order's window ({@link IntentSql})
	 * @param firstSent reminder 1 already went out for this order
	 * @param lastSentAt the latest reminder of this order, null = none yet
	 */
	public record Candidate(PaymentOrder order, Instant qrAt, boolean firstSent, Instant lastSentAt) {
	}

	/**
	 * Admin numbers: {@code sent} reminder mails, {@code paidAfter} distinct orders confirmed within 24 hours after one
	 * of their reminders.
	 */
	public record Stats(long sent, long paidAfter) {
	}

	/**
 * Open orders (PENDING, or PAID_CLAIMED without the money) of active non-staff members, still valid, created at least
	 * {@code minAge} ago, whose QR was shown in this order's window, without a reminder yet, no reminder about another order within
	 * {@code perUser} (a reminder about an order the member replaced by a newer one does not count), no live paid access
	 * that already covers the order, no "Nhắc đơn" mail sent by an admin, and no other order paid since 24 hours before this
	 * one was created (29/12/2026: checkout opened a Max order by itself right after a buyer paid). Live paid access covers an
	 * order when the order sells no notebook (notebooks are never part of Pro or Max) and a live PAYMENT entitlement is
	 * MAX or of the order's tier: paid Pro still gets reminded about a Max upgrade, a notebook or a combo (16/12/2026),
	 * never about more Pro. The orders are locked (skip locked) so a payment confirmed meanwhile waits for this
	 * transaction.
	 */
	public List<Candidate> candidates(Instant now, Duration minAge, Duration perUser, int limit) {
		return jdbc.sql("""
				select %s, q.qr_at, r.first_sent, r.last_sent
				from payment_order x
				join app_user u on u.id = x.user_id and u.status = 'ACTIVE'
				join role ro on ro.id = u.role_id and ro.rank <= :memberRank
				%s
				cross join lateral (select least(x.claimed_at,
				    (select min(f.created_at) from funnel_event f
				     where f.user_id = x.user_id
				       and (f.event in ('checkout_copied', 'checkout_qr_shown')
				            or (f.event = 'checkout_left' and f.detail in ('qr', 'copied', 'claimed')))
				       and f.day between cast((w.since at time zone 'Asia/Ho_Chi_Minh') as date)
				                     and cast((w.until at time zone 'Asia/Ho_Chi_Minh') as date)
				       and f.created_at between w.since and w.until)) as qr_at) q
				cross join lateral (select coalesce(bool_or(o.seq = 1), false) as first_sent,
				                           max(o.sent_at) as last_sent
				                    from order_reminder o where o.order_id = x.id) r
				where x.status in ('PENDING', 'PAID_CLAIMED')
				  and x.expires_at > :now
				  and i.intent_rank >= 1
				  and q.qr_at is not null
				  and x.created_at <= :createdBefore
				  and x.nudged_at is null
				  and not r.first_sent
				  and not exists (select 1 from order_reminder o
				                  join payment_order po on po.id = o.order_id
				                  where o.user_id = x.user_id and o.order_id <> x.id and o.sent_at > :userSince
				                    and po.cancel_reason is distinct from 'replaced')
				  and not exists (select 1 from payment_order p
				                  where p.user_id = x.user_id and p.id <> x.id and p.status = 'CONFIRMED'
				                    and p.confirmed_at >= x.created_at - interval '24 hours')
				  and not (x.notebook is null and x.course is null and exists (select 1 from entitlement e
				                  where e.user_id = x.user_id and e.source = 'PAYMENT' and e.revoked_at is null
				                    and (e.expires_at is null or e.expires_at > :now)
				                    and (e.plan = 'MAX' or e.plan = x.tier)))
				order by x.expires_at, x.id
				limit :limit
				for update of x skip locked
				""".formatted(COLUMNS, IntentSql.JOIN))
			.param("now", Rows.ts(now))
			.param("memberRank", MEMBER_RANK)
			.param("createdBefore", Rows.ts(now.minus(minAge)))
			.param("userSince", Rows.ts(now.minus(perUser)))
			.param("limit", limit)
			.query((rs, n) -> new Candidate(PaymentRepository.order(rs, n), Rows.instant(rs, "qr_at"),
					rs.getBoolean("first_sent"), Rows.instant(rs, "last_sent")))
			.list();
	}

	/**
	 * Records the reminder unless one was already sent for this order, or the member got a reminder about another order
	 * after {@code userSince} (orders they replaced by a newer one aside).
	 * @return true when this call recorded it (then, and only then, the mail is queued)
	 */
	public boolean record(long orderId, long userId, int seq, String variant, Instant at, Instant userSince) {
		return jdbc.sql("""
				insert into order_reminder (order_id, user_id, seq, variant, sent_at)
				select :order, :user, :seq, :variant, :at
				where not exists (select 1 from order_reminder r
				                  join payment_order po on po.id = r.order_id
				                  where r.user_id = :user and r.order_id <> :order and r.sent_at > :userSince
				                    and po.cancel_reason is distinct from 'replaced')
				  and not exists (select 1 from order_reminder r where r.order_id = :order)
				on conflict (order_id, seq) do nothing
				""")
			.param("order", orderId)
			.param("user", userId)
			.param("seq", seq)
			.param("variant", variant)
			.param("at", Rows.ts(at))
			.param("userSince", Rows.ts(userSince))
			.update() == 1;
	}

	/** Reminders sent in [{@code from}, {@code to}) (null = open end) and the orders paid within 24 hours after one. */
	public Stats stats(Instant from, Instant to) {
		return jdbc.sql("""
				select count(*) as sent,
				       count(distinct case when p.status = 'CONFIRMED' and p.confirmed_at >= r.sent_at
				                                and p.confirmed_at <= r.sent_at + interval '24 hours'
				                           then r.order_id end) as paid_after
				from order_reminder r
				join payment_order p on p.id = r.order_id
				where (cast(:from as timestamptz) is null or r.sent_at >= cast(:from as timestamptz))
				  and (cast(:to as timestamptz) is null or r.sent_at < cast(:to as timestamptz))
				""")
			.param("from", from == null ? null : Rows.ts(from))
			.param("to", to == null ? null : Rows.ts(to))
			.query((rs, n) -> new Stats(rs.getLong("sent"), rs.getLong("paid_after")))
			.single();
	}

}
