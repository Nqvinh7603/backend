package com.vinhnq.api.content.persistence;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** Outbox of CDN URLs to purge; one row per URL (re-enqueueing only moves its time). */
@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class CdnPurgeRepository {

	public record Pending(long id, String url, int attempts) {
	}

	private final JdbcClient jdbc;

	private final NamedParameterJdbcTemplate batch;

	public void enqueue(List<String> urls, Instant notBefore) {
		MapSqlParameterSource[] rows = urls.stream()
			.map(url -> new MapSqlParameterSource().addValue("url", url).addValue("at", Timestamp.from(notBefore)))
			.toArray(MapSqlParameterSource[]::new);
		batch.batchUpdate("""
				insert into cdn_purge (url, not_before) values (:url, :at)
				on conflict (url) do update set not_before = greatest(cdn_purge.not_before, excluded.not_before),
				    attempts = 0, last_error = null""", rows);
	}

	/** Due rows, locked for this transaction; other replicas skip them. */
	public List<Pending> claimDue(int limit) {
		return jdbc.sql("""
				select id, url, attempts from cdn_purge where not_before <= now()
				order by not_before, id limit :limit for update skip locked""")
			.param("limit", limit)
			.query((rs, n) -> new Pending(rs.getLong(1), rs.getString(2), rs.getInt(3)))
			.list();
	}

	public void delete(List<Long> ids) {
		if (!ids.isEmpty()) {
			jdbc.sql("delete from cdn_purge where id in (:ids)").param("ids", ids).update();
		}
	}

	public void retry(long id, int attempts, Instant notBefore, String error) {
		jdbc.sql("update cdn_purge set attempts = :attempts, not_before = :at, last_error = :error where id = :id")
			.param("attempts", attempts)
			.param("at", Timestamp.from(notBefore))
			.param("error", error == null ? null : error.substring(0, Math.min(error.length(), 1000)))
			.param("id", id)
			.update();
	}

	public long pending() {
		return jdbc.sql("select count(*) from cdn_purge").query(Long.class).single();
	}

}
