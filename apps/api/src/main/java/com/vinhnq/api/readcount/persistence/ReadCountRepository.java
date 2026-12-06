package com.vinhnq.api.readcount.persistence;

import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.Map;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** post_read (one row per reader, post and day), post_read_total (rolled-up totals) and the rollup watermark. */
@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class ReadCountRepository {

	private final JdbcClient jdbc;

	/** Reads counted today from this (hashed) address, across all posts. */
	public int countedFromIp(LocalDate day, String ipHash) {
		return jdbc.sql("select count(*) from post_read where day = :d and ip_hash = :ip")
			.param("d", day)
			.param("ip", ipHash)
			.query(Integer.class)
			.single();
	}

	/** @return true when this reader had not been counted for this post today */
	public boolean insert(String slug, LocalDate day, String visitorHash, String ipHash, Instant now) {
		return jdbc.sql("""
				insert into post_read (slug, day, visitor_hash, ip_hash, first_at) values (:s, :d, :v, :ip, :now)
				on conflict (slug, day, visitor_hash) do nothing
				""")
			.param("s", slug)
			.param("d", day)
			.param("v", visitorHash)
			.param("ip", ipHash)
			.param("now", Timestamp.from(now))
			.update() == 1;
	}

	/** Locks and returns the watermark (rows with id &lt;= it are already in the totals). */
	public long lockWatermark() {
		return jdbc.sql("select last_id from post_read_rollup where id = 1 for update").query(Long.class).single();
	}

	/**
	 * Highest id among rows written before {@code settledBefore}. Identity values can commit out of order; a row older
	 * than that cut-off has long committed, so nothing below the returned id can still appear later.
	 */
	public long settledMaxId(long after, Instant settledBefore) {
		return jdbc.sql("select coalesce(max(id), :after) from post_read where id > :after and first_at < :before")
			.param("after", after)
			.param("before", Timestamp.from(settledBefore))
			.query(Long.class)
			.single();
	}

	/** Adds the rows in (after, upTo] to the totals. @return number of posts whose total changed */
	public int addToTotals(long after, long upTo, Instant now) {
		return jdbc.sql("""
				insert into post_read_total (slug, total, updated_at)
				select slug, count(*), :now from post_read where id > :after and id <= :upTo group by slug
				on conflict (slug) do update set total = post_read_total.total + excluded.total, updated_at = excluded.updated_at
				""")
			.param("after", after)
			.param("upTo", upTo)
			.param("now", Timestamp.from(now))
			.update();
	}

	public void moveWatermark(long lastId, Instant now) {
		jdbc.sql("update post_read_rollup set last_id = :id, rolled_at = :now where id = 1")
			.param("id", lastId)
			.param("now", Timestamp.from(now))
			.update();
	}

	/** Drops rows of days before {@code day} that are already rolled up (they only served the per-day dedupe). */
	public int purge(LocalDate day, long rolledUpTo) {
		return jdbc.sql("delete from post_read where day < :d and id <= :id")
			.param("d", day)
			.param("id", rolledUpTo)
			.update();
	}

	/** slug -&gt; total for posts with at least {@code min} reads, biggest first. */
	public Map<String, Long> totals(long min) {
		Map<String, Long> totals = new LinkedHashMap<>();
		jdbc.sql("select slug, total from post_read_total where total >= :min order by total desc, slug")
			.param("min", min)
			.query(rs -> {
				totals.put(rs.getString("slug"), rs.getLong("total"));
			});
		return totals;
	}

}
