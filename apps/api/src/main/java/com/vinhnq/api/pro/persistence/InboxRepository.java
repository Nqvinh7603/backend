package com.vinhnq.api.pro.persistence;

import com.vinhnq.api.pro.domain.InboxPage;
import com.vinhnq.api.pro.domain.InboxQuery;
import com.vinhnq.api.shared.domain.PageResult;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/**
 * Numbered pages over payment orders and Pro requests together (the admin "Đơn hàng" table). Returns only the row keys, in
 * table order; {@link PaymentRepository#adminByIds} and {@link RequestRepository#adminByIds} load the rows.
 */
@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class InboxRepository {

	/**
	 * Both tables as (kind, id, pin, created_at, status, noise, expires_at, amount_vnd), already narrowed by the search
	 * and the created-at range [from, to). noise = 1 for
	 * an order that needs nobody: replaced at checkout (switched plan / voucher), EXPIRED, or PENDING past its expiry.
	 */
	private static final String ROWS = """
			with inbox as (
			  select 'ORDER' as kind, x.id, case when x.status = 'PAID_CLAIMED' then 1 else 0 end as pin, x.created_at,
			         x.status,
			         case when x.status = 'EXPIRED' or (x.status = 'CANCELLED' and x.cancel_reason = 'replaced')
			                   or (x.status = 'PENDING' and x.expires_at <= :now) then 1 else 0 end as noise,
			         x.expires_at, x.amount_vnd
			  from payment_order x left join app_user u on u.id = x.user_id
			  where (cast(:q as varchar) is null or lower(u.email) like cast(:q as varchar)
			         or x.code = upper(cast(:raw as varchar)))
			    and (cast(:from as timestamptz) is null or x.created_at >= cast(:from as timestamptz))
			    and (cast(:to as timestamptz) is null or x.created_at < cast(:to as timestamptz))
			  union all
			  select 'REQUEST', x.id, case when x.status = 'PENDING' then 1 else 0 end, x.created_at, x.status, 0,
			         cast(null as timestamptz), 0
			  from pro_request x join app_user u on u.id = x.user_id
			  where (cast(:q as varchar) is null or lower(u.email) like cast(:q as varchar))
			    and (cast(:from as timestamptz) is null or x.created_at >= cast(:from as timestamptz))
			    and (cast(:to as timestamptz) is null or x.created_at < cast(:to as timestamptz))
			)
			""";

	private static final String FILTER = """
			where (cast(:kind as varchar) is null or kind = cast(:kind as varchar))
			  and (cast(:status as varchar) is null or status = cast(:status as varchar)
			       or (cast(:status as varchar) = 'ACTION' and pin = 1))
			  and (noise = 0 or cast(:noise as boolean) or cast(:status as varchar) = 'EXPIRED')
			""";

	private final JdbcClient jdbc;

	/** A row of the table: which table, its id, and whether it is pinned (needs an admin). */
	public record Key(String kind, long id, boolean pinned) {
	}

	/** Order: pinned first, newest first, then kind and id so rows never swap between pages. */
	public List<Key> page(InboxQuery query, Instant now) {
		Map<String, Object> params = params(query, now);
		params.put("offset", PageResult.offset(query.page(), query.size()));
		params.put("limit", query.size());
		return jdbc.sql(ROWS + "select kind, id, pin from inbox " + FILTER
				+ " order by pin desc, created_at desc, kind desc, id desc offset :offset limit :limit")
			.params(params)
			.query((rs, n) -> new Key(rs.getString("kind"), rs.getLong("id"), rs.getInt("pin") == 1))
			.list();
	}

	/** {total, pinned} for the same filters. */
	public long[] counts(InboxQuery query, Instant now) {
		return jdbc.sql(ROWS + "select count(*) as total, count(*) filter (where pin = 1) as pinned from inbox " + FILTER)
			.params(params(query, now))
			.query((rs, n) -> new long[] { rs.getLong("total"), rs.getLong("pinned") })
			.single();
	}

	/**
	 * Real orders of the search, whatever the kind / status filter and the noise toggle (see {@link InboxPage.Summary}).
	 * The intent stage is looked up for open PENDING rows only (the join leaves {@code x} null for the rest).
	 */
	public InboxPage.Summary summary(InboxQuery query, Instant now) {
		return jdbc.sql(ROWS + """
				select count(*) filter (where b.kind = 'ORDER' and b.status = 'CONFIRMED') as paid,
				       coalesce(sum(b.amount_vnd) filter (where b.kind = 'ORDER' and b.status = 'CONFIRMED'), 0) as revenue,
				       count(*) filter (where b.kind = 'ORDER' and b.status = 'PENDING' and b.noise = 0 and i.intent_rank >= 2) as pending,
				       count(*) filter (where b.kind = 'ORDER' and b.status = 'PENDING' and b.noise = 0 and i.intent_rank < 2) as browsing,
				       count(*) filter (where b.kind = 'ORDER' and b.status = 'PAID_CLAIMED') as claimed,
				       count(*) filter (where b.kind = 'REQUEST' and b.status = 'PENDING') as requests
				from inbox b
				left join payment_order x on b.kind = 'ORDER' and b.status = 'PENDING' and b.noise = 0
				                         and x.id = b.id
				""" + IntentSql.JOIN)
			.params(params(query, now))
			.query((rs, n) -> new InboxPage.Summary(rs.getLong("paid"), rs.getLong("revenue"), rs.getLong("pending"),
					rs.getLong("claimed"), rs.getLong("requests"), 0, rs.getLong("browsing"), 0, 0))
			.single();
	}

	private static Map<String, Object> params(InboxQuery query, Instant now) {
		Map<String, Object> params = new HashMap<>();
		params.put("now", Rows.ts(now));
		params.put("noise", query.showNoise());
		params.put("q", Rows.like(query.q()));
		params.put("raw", query.q() == null ? null : query.q().strip());
		params.put("kind", query.kind());
		params.put("status", query.status());
		params.put("from", query.from() == null ? null : Rows.ts(query.from()));
		params.put("to", query.to() == null ? null : Rows.ts(query.to()));
		return params;
	}

}
