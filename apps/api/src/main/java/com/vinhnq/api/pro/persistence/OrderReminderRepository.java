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
 * Reminders for unpaid Pro orders ({@code order_reminder}): who may get one and what was sent. Intent comes from the
 * order itself (claimed) and from the checkout funnel ({@code funnel_event}, browser events of the buyer).
 */
@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class OrderReminderRepository {

	private static final String COLUMNS = "x.id, x.code, x.user_id, x.plan_code, x.amount_vnd, x.regular_vnd, x.months, x.promo, x.status, x.created_at, x.expires_at, x.claimed_at, x.confirmed_at, x.confirmed_by, x.cancelled_at, x.cancel_reason, x.provider_ref, x.voucher_code, x.bonus_months, x.days, x.tier, x.lifetime_discount, x.notebook, x.credit_vnd, x.credit_days, x.credit_entitlements";

	private final JdbcClient jdbc;

	/**
	 * @param intentAt the earliest intent signal on this order: the claim, a copied payment field, a checkout left at
	 * "copied" / "claimed", or a checkout left at "qr" at least {@code minStay} after the QR was shown
	 */
	public record Candidate(PaymentOrder order, Instant intentAt) {
	}

	/**
	 * Open orders (PENDING, or PAID_CLAIMED without the money) of active members whose reminder time may have come
	 * ({@code expires_at - lead <= now}, created at least {@code minAge} ago, still valid), with intent, no reminder
	 * for this order nor for this member within {@code perUser}, no live paid Pro and no other order paid since.
	 * The orders are locked (skip locked) so a payment confirmed meanwhile waits for this transaction.
	 */
	public List<Candidate> candidates(Instant now, Duration lead, Duration minAge, Duration perUser, Duration minStay,
			int limit) {
		return jdbc.sql("""
				select %s, i.intent_at
				from payment_order x
				join app_user u on u.id = x.user_id and u.status = 'ACTIVE'
				cross join lateral (
				    select cast((x.created_at at time zone 'Asia/Ho_Chi_Minh') as date) as since_day) d
				cross join lateral (select least(
				    x.claimed_at,
				    (select min(f.created_at) from funnel_event f
				     where f.user_id = x.user_id and f.day >= d.since_day and f.created_at >= x.created_at
				       and (f.event = 'checkout_copied'
				            or (f.event = 'checkout_left' and f.detail in ('copied', 'claimed')))),
				    (select min(l.created_at) from funnel_event q
				     join funnel_event l on l.user_id = q.user_id and l.event = 'checkout_left' and l.detail = 'qr'
				                         and l.day >= d.since_day and l.created_at >= q.created_at + make_interval(secs => cast(:minStay as double precision))
				     where q.user_id = x.user_id and q.event = 'checkout_qr_shown' and q.day >= d.since_day
				       and q.created_at >= x.created_at)) as intent_at) i
				where x.status in ('PENDING', 'PAID_CLAIMED')
				  and x.expires_at > :now
				  and x.expires_at <= :leadEnd
				  and x.created_at <= :createdBefore
				  and i.intent_at is not null
				  and not exists (select 1 from order_reminder r where r.order_id = x.id)
				  and not exists (select 1 from order_reminder r where r.user_id = x.user_id and r.sent_at > :userSince)
				  and not exists (select 1 from payment_order p
				                  where p.user_id = x.user_id and p.id <> x.id and p.status = 'CONFIRMED'
				                    and p.confirmed_at >= x.created_at)
				  and not exists (select 1 from entitlement e
				                  where e.user_id = x.user_id and e.source = 'PAYMENT' and e.revoked_at is null
				                    and (e.expires_at is null or e.expires_at > :now))
				order by x.expires_at, x.id
				limit :limit
				for update of x skip locked
				""".formatted(COLUMNS))
			.param("now", Rows.ts(now))
			.param("leadEnd", Rows.ts(now.plus(lead)))
			.param("createdBefore", Rows.ts(now.minus(minAge)))
			.param("userSince", Rows.ts(now.minus(perUser)))
			.param("minStay", minStay.toSeconds())
			.param("limit", limit)
			.query((rs, n) -> new Candidate(PaymentRepository.order(rs, n), Rows.instant(rs, "intent_at")))
			.list();
	}

	/**
	 * Records the reminder unless this order already has one or the member got one after {@code userSince}.
	 * @return true when this call recorded it (then, and only then, the mail is queued)
	 */
	public boolean record(long orderId, long userId, String variant, Instant at, Instant userSince) {
		return jdbc.sql("""
				insert into order_reminder (order_id, user_id, variant, sent_at)
				select :order, :user, :variant, :at
				where not exists (select 1 from order_reminder r where r.user_id = :user and r.sent_at > :userSince)
				on conflict (order_id) do nothing
				""")
			.param("order", orderId)
			.param("user", userId)
			.param("variant", variant)
			.param("at", Rows.ts(at))
			.param("userSince", Rows.ts(userSince))
			.update() == 1;
	}

}
