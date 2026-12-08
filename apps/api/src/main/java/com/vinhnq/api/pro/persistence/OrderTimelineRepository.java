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
 * What happened around one order, for the admin order detail (read only): the audit rows of the order, the buyer's
 * checkout funnel events (QR shown, field copied, left…) while the order was open, and the mails sent to the buyer
 * about it (reminder, payment received). Funnel events and mails are not keyed by order: they are the buyer's within
 * the order's lifetime, so two orders open at once would share them (one open order per member makes that rare).
 */
@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class OrderTimelineRepository {

	/** Funnel events start a little before the order (checkout_opened comes first). */
	static final Duration LEAD = Duration.ofMinutes(10);

	/** Mails after the order closed (the "payment received" mail goes out after the commit). */
	static final Duration TAIL = Duration.ofDays(1);

	private final JdbcClient jdbc;

	/**
	 * @param kind {@code audit.<action>}, {@code funnel.<event>} or {@code mail.<kind>}
	 * @param detail audit: provider ref / reason / bank ref; funnel: the event detail; mail: its status
	 */
	public record Entry(Instant at, String kind, String detail) {
	}

	public List<Entry> forOrder(PaymentOrder order, String buyerEmail, List<String> mailKinds) {
		Instant end = order.confirmedAt() != null ? order.confirmedAt()
				: order.cancelledAt() != null ? order.cancelledAt() : order.expiresAt();
		return jdbc.sql("""
				select at, kind, detail from (
				  select a.at, 'audit.' || a.action as kind,
				         coalesce(a.detail ->> 'providerRef', a.detail ->> 'reason', a.detail ->> 'note', '') as detail
				  from audit_log a where a.target = :target
				  union all
				  select f.created_at, 'funnel.' || f.event, f.detail
				  from funnel_event f
				  where f.user_id = :user and f.event like 'checkout%' and f.created_at between :from and :end
				  union all
				  select coalesce(m.sent_at, m.created_at), 'mail.' || m.kind, m.status
				  from mail_outbox m
				  where m.recipient = :email and m.kind in (:kinds) and m.created_at between :from and :mailEnd
				) t order by at, kind
				""")
			.param("target", "payment_order:" + order.code())
			.param("user", order.userId())
			.param("from", Rows.ts(order.createdAt().minus(LEAD)))
			.param("end", Rows.ts(end))
			.param("email", buyerEmail == null ? "" : buyerEmail)
			.param("kinds", mailKinds)
			.param("mailEnd", Rows.ts(end.plus(TAIL)))
			.query((rs, n) -> new Entry(Rows.instant(rs, "at"), rs.getString("kind"), rs.getString("detail")))
			.list();
	}

}
