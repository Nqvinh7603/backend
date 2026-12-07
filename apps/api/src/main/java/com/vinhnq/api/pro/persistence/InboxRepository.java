package com.vinhnq.api.pro.persistence;

import com.vinhnq.api.pro.domain.InboxQuery;
import com.vinhnq.api.shared.domain.PageResult;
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

	/** Both tables as (kind, id, pin, created_at, status), already narrowed by the search. */
	private static final String ROWS = """
			with inbox as (
			  select 'ORDER' as kind, x.id, case when x.status = 'PAID_CLAIMED' then 1 else 0 end as pin, x.created_at,
			         x.status
			  from payment_order x left join app_user u on u.id = x.user_id
			  where (cast(:q as varchar) is null or lower(u.email) like cast(:q as varchar)
			         or x.code = upper(cast(:raw as varchar)))
			  union all
			  select 'REQUEST', x.id, case when x.status = 'PENDING' then 1 else 0 end, x.created_at, x.status
			  from pro_request x join app_user u on u.id = x.user_id
			  where (cast(:q as varchar) is null or lower(u.email) like cast(:q as varchar))
			)
			""";

	private static final String FILTER = """
			where (cast(:kind as varchar) is null or kind = cast(:kind as varchar))
			  and (cast(:status as varchar) is null or status = cast(:status as varchar)
			       or (cast(:status as varchar) = 'ACTION' and pin = 1))
			""";

	private final JdbcClient jdbc;

	/** A row of the table: which table, its id, and whether it is pinned (needs an admin). */
	public record Key(String kind, long id, boolean pinned) {
	}

	/** Order: pinned first, newest first, then kind and id so rows never swap between pages. */
	public List<Key> page(InboxQuery query) {
		Map<String, Object> params = params(query);
		params.put("offset", PageResult.offset(query.page(), query.size()));
		params.put("limit", query.size());
		return jdbc.sql(ROWS + "select kind, id, pin from inbox " + FILTER
				+ " order by pin desc, created_at desc, kind desc, id desc offset :offset limit :limit")
			.params(params)
			.query((rs, n) -> new Key(rs.getString("kind"), rs.getLong("id"), rs.getInt("pin") == 1))
			.list();
	}

	/** {total, pinned} for the same filters. */
	public long[] counts(InboxQuery query) {
		return jdbc.sql(ROWS + "select count(*) as total, count(*) filter (where pin = 1) as pinned from inbox " + FILTER)
			.params(params(query))
			.query((rs, n) -> new long[] { rs.getLong("total"), rs.getLong("pinned") })
			.single();
	}

	private static Map<String, Object> params(InboxQuery query) {
		Map<String, Object> params = new HashMap<>();
		params.put("q", Rows.like(query.q()));
		params.put("raw", query.q() == null ? null : query.q().strip());
		params.put("kind", query.kind());
		params.put("status", query.status());
		return params;
	}

}
