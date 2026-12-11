package com.vinhnq.api.pro.persistence;

/**
 * SQL for {@link com.vinhnq.api.pro.domain.IntentStage}: joins {@code i.intent_rank} (0 OPENED, 1 QR, 2 COPIED,
 * 3 CLAIMED) to a query over {@code payment_order x}, one correlated lookup per row in the same statement (no N+1).
 * <p>
 * Window: the buyer's checkout funnel events from the order's creation to its end (confirmed, cancelled or expiry).
 * {@code funnel_event} keeps one row per member, event, detail and Vietnam day (its first time), so a QR shown for an
 * order the member then replaced by switching plan is not written again for the new order: the window starts at the
 * first order of that same-day replacement chain (orders cancelled as "replaced", no other order in between).
 */
final class IntentSql {

	/** Adds {@code i.intent_rank}; needs {@code x} (payment_order) in scope. */
	static final String JOIN = """
			 cross join lateral (
			   select coalesce((
			     select min(p.created_at) from payment_order p
			     where p.user_id = x.user_id and p.id <> x.id and p.status = 'CANCELLED' and p.cancel_reason = 'replaced'
			       and p.created_at < x.created_at
			       and p.created_at >= (date_trunc('day', x.created_at at time zone 'Asia/Ho_Chi_Minh') at time zone 'Asia/Ho_Chi_Minh')
			       and not exists (select 1 from payment_order o
			                       where o.user_id = x.user_id and o.created_at > p.created_at and o.created_at < x.created_at
			                         and not (o.status = 'CANCELLED' and o.cancel_reason = 'replaced'))), x.created_at) as since,
			     coalesce(x.confirmed_at, x.cancelled_at, x.expires_at) as until) w
			 cross join lateral (
			   select case when x.claimed_at is not null then 3 else coalesce(max(
			            case when f.event = 'checkout_copied' or (f.event = 'checkout_left' and f.detail <> 'qr') then 2 else 1 end), 0) end
			          as intent_rank
			   from funnel_event f
			   where f.user_id = x.user_id
			     and (f.event in ('checkout_copied', 'checkout_qr_shown')
			          or (f.event = 'checkout_left' and f.detail in ('qr', 'copied', 'claimed')))
			     and f.day between cast((w.since at time zone 'Asia/Ho_Chi_Minh') as date)
			                   and cast((w.until at time zone 'Asia/Ho_Chi_Minh') as date)
			     and f.created_at between w.since and w.until) i
			""";

	private IntentSql() {
	}

}
