package com.vinhnq.api.pro.persistence;

import com.vinhnq.api.pro.domain.InboxQuery;
import com.vinhnq.api.pro.domain.InboxQuery.Cursor;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/**
 * Keyset over payment orders and Pro requests together (the admin "Đơn hàng" table). Returns only the row keys, in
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

	/** A row of the table and its keyset position. */
	public record Key(String kind, long id, Cursor cursor) {
	}

	public List<Key> page(InboxQuery query, int limit) {
		Map<String, Object> params = params(query);
		String keyset = "";
		if (query.after() != null) {
			Cursor after = query.after();
			keyset = " and (pin, created_at, kind, id) < (:cPin, :cAt, cast(:cKind as varchar), :cId)";
			params.put("cPin", after.pinned() ? 1 : 0);
			params.put("cAt", Rows.ts(after.createdAt()));
			params.put("cKind", after.kind());
			params.put("cId", after.id());
		}
		params.put("limit", limit);
		return jdbc.sql(ROWS + "select kind, id, pin, created_at from inbox " + FILTER + keyset
				+ " order by pin desc, created_at desc, kind desc, id desc limit :limit")
			.params(params)
			.query((rs, n) -> {
				String kind = rs.getString("kind");
				long id = rs.getLong("id");
				return new Key(kind, id, new Cursor(rs.getInt("pin") == 1, Rows.instant(rs, "created_at"), kind, id));
			})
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
