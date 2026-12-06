package com.vinhnq.api.pro.persistence;

import com.vinhnq.api.pro.domain.AdminRequest;
import com.vinhnq.api.pro.domain.ProRequest;
import com.vinhnq.api.pro.domain.RequestStatus;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class RequestRepository {

	private static final String COLUMNS = "x.id, x.user_id, x.status, x.goal, x.profile_url, x.locale, x.created_at, x.decided_at, x.decided_by, x.decision_note";

	private final JdbcClient jdbc;

	public long insert(long userId, String goal, String profileUrl, String locale) {
		return jdbc.sql("""
				insert into pro_request (user_id, goal, profile_url, locale)
				values (:userId, cast(:goal as varchar), cast(:url as varchar), :locale) returning id
				""")
			.param("userId", userId)
			.param("goal", goal)
			.param("url", profileUrl)
			.param("locale", locale)
			.query(Long.class)
			.single();
	}

	public Optional<ProRequest> findById(long id) {
		return jdbc.sql("select " + COLUMNS + " from pro_request x where x.id = :id")
			.param("id", id)
			.query(RequestRepository::request)
			.optional();
	}

	public Optional<ProRequest> latestFor(long userId) {
		return jdbc.sql("select " + COLUMNS + " from pro_request x where x.user_id = :userId order by x.id desc limit 1")
			.param("userId", userId)
			.query(RequestRepository::request)
			.optional();
	}

	public Optional<ProRequest> pendingFor(long userId) {
		return jdbc.sql("select " + COLUMNS + " from pro_request x where x.user_id = :userId and x.status = 'PENDING'")
			.param("userId", userId)
			.query(RequestRepository::request)
			.optional();
	}

	public int countSince(long userId, Instant since) {
		return jdbc.sql("select count(*) from pro_request where user_id = :userId and created_at > :since")
			.param("userId", userId)
			.param("since", Rows.ts(since))
			.query(Integer.class)
			.single();
	}

	/** PENDING → {@code status}; false if it was decided meanwhile. */
	public boolean decide(long id, RequestStatus status, Long by, String note, Instant at) {
		return jdbc.sql("""
				update pro_request set status = :status, decided_at = :at, decided_by = cast(:by as bigint),
				  decision_note = cast(:note as varchar)
				where id = :id and status = 'PENDING'
				""")
			.param("status", status.name())
			.param("at", Rows.ts(at))
			.param("by", by)
			.param("note", note)
			.param("id", id)
			.update() == 1;
	}

	/** Newest first; null status = all. */
	public List<AdminRequest> page(RequestStatus status, String q, Long before, int limit) {
		return jdbc.sql("select " + COLUMNS + ", " + Rows.USER_COLUMNS + ", d.email as decided_email"
				+ " from pro_request x" + Rows.USER_JOIN + " left join app_user d on d.id = x.decided_by"
				+ " where (cast(:status as varchar) is null or x.status = cast(:status as varchar))"
				+ " and (cast(:before as bigint) is null or x.id < cast(:before as bigint))"
				+ " and (cast(:q as varchar) is null or lower(u.email) like cast(:q as varchar))"
				+ " order by x.id desc limit :limit")
			.param("status", status == null ? null : status.name())
			.param("before", before)
			.param("q", Rows.like(q))
			.param("limit", limit)
			.query((rs, n) -> new AdminRequest(request(rs, n), Rows.user(rs), rs.getString("decided_email")))
			.list();
	}

	/** Admin rows of these requests (any order; the caller sorts). */
	public List<AdminRequest> adminByIds(List<Long> ids) {
		if (ids.isEmpty()) {
			return List.of();
		}
		return jdbc.sql("select " + COLUMNS + ", " + Rows.USER_COLUMNS + ", d.email as decided_email"
				+ " from pro_request x" + Rows.USER_JOIN + " left join app_user d on d.id = x.decided_by"
				+ " where x.id in (:ids)")
			.param("ids", ids)
			.query((rs, n) -> new AdminRequest(request(rs, n), Rows.user(rs), rs.getString("decided_email")))
			.list();
	}

	static ProRequest request(ResultSet rs, int n) throws SQLException {
		return new ProRequest(rs.getLong("id"), rs.getLong("user_id"), RequestStatus.valueOf(rs.getString("status")),
				rs.getString("goal"), rs.getString("profile_url"), rs.getString("locale"),
				Rows.instant(rs, "created_at"), Rows.instant(rs, "decided_at"), Rows.nullableLong(rs, "decided_by"),
				rs.getString("decision_note"));
	}

}
