package com.vinhnq.api.pro.persistence;

import com.vinhnq.api.pro.domain.NotebookGrant;
import java.util.List;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** Notebooks members own ({@code notebook_entitlement}, V52): permanent, one row per member and notebook. */
@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class NotebookRepository {

	private final JdbcClient jdbc;

	/** Notebook ids this member owns, sorted. */
	public List<String> owned(long userId) {
		return jdbc.sql("select notebook from notebook_entitlement where user_id = :userId order by notebook")
			.param("userId", userId)
			.query(String.class)
			.list();
	}

	/**
	 * Grants each notebook the member does not own yet (owned ones are kept as they are).
	 * @return the notebooks granted by this call
	 */
	public List<String> grant(long userId, List<String> notebooks, String source, Long orderId, Long grantedBy,
			String note) {
		return notebooks.stream()
			.filter(notebook -> jdbc.sql("""
					insert into notebook_entitlement (user_id, notebook, source, order_id, granted_by, note)
					values (:userId, :notebook, :source, cast(:orderId as bigint), cast(:grantedBy as bigint),
					        cast(:note as varchar))
					on conflict (user_id, notebook) do nothing
					""")
				.param("userId", userId)
				.param("notebook", notebook)
				.param("source", source)
				.param("orderId", orderId)
				.param("grantedBy", grantedBy)
				.param("note", note)
				.update() == 1)
			.toList();
	}

	/** Latest grants (all members, or one), newest first, for the admin. */
	public List<NotebookGrant> recent(Long userId, int limit) {
		return jdbc.sql("select x.notebook, x.source, x.order_id, x.note, x.created_at, o.code as order_code, "
				+ Rows.USER_COLUMNS + " from notebook_entitlement x" + Rows.USER_JOIN
				+ " left join payment_order o on o.id = x.order_id"
				+ " where (cast(:userId as bigint) is null or x.user_id = :userId)"
				+ " order by x.created_at desc, x.user_id, x.notebook limit :limit")
			.param("userId", userId)
			.param("limit", limit)
			.query((rs, n) -> new NotebookGrant(Rows.user(rs), rs.getString("notebook"), rs.getString("source"),
					rs.getString("order_code"), rs.getString("note"), Rows.instant(rs, "created_at")))
			.list();
	}

}
