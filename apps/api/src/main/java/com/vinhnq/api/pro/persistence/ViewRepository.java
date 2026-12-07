package com.vinhnq.api.pro.persistence;

import com.vinhnq.api.pro.domain.AlertKind;
import com.vinhnq.api.pro.domain.ProAlert;
import com.vinhnq.api.pro.domain.QuestionView;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** question_view (distinct-per-day counting, sharing signals) and pro_alert. */
@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class ViewRepository {

	private final JdbcClient jdbc;

	public boolean countedToday(long userId, LocalDate day, String question) {
		return jdbc.sql("select exists (select 1 from question_view where user_id = :u and day = :d and question = :q)")
			.param("u", userId)
			.param("d", day)
			.param("q", question)
			.query(Boolean.class)
			.single();
	}

	public int distinctToday(long userId, LocalDate day) {
		return jdbc.sql("select count(distinct question) from question_view where user_id = :u and day = :d")
			.param("u", userId)
			.param("d", day)
			.query(Integer.class)
			.single();
	}

	public void upsert(long userId, LocalDate day, String question, String sessionHash, String ipHash,
			String country, String uaHash, Instant now) {
		jdbc.sql("""
				insert into question_view (user_id, day, question, session_hash, first_at, last_at, ip_hash, country, ua_hash)
				values (:u, :d, :q, :s, :now, :now, cast(:ip as char(64)), cast(:country as char(2)), cast(:ua as char(64)))
				on conflict (user_id, day, question, session_hash) do update
				  set hits = question_view.hits + 1, last_at = excluded.last_at,
				      ip_hash = coalesce(excluded.ip_hash, question_view.ip_hash),
				      country = coalesce(excluded.country, question_view.country)
				""")
			.param("u", userId)
			.param("d", day)
			.param("q", question)
			.param("s", sessionHash)
			.param("now", Rows.ts(now))
			.param("ip", ipHash)
			.param("country", country)
			.param("ua", uaHash)
			.update();
	}

	public int distinctCountries(long userId, LocalDate day) {
		return jdbc.sql("select count(distinct country) from question_view where user_id = :u and day = :d and country is not null")
			.param("u", userId)
			.param("d", day)
			.query(Integer.class)
			.single();
	}

	public int distinctSessions(long userId, LocalDate day) {
		return jdbc.sql("select count(distinct session_hash) from question_view where user_id = :u and day = :d")
			.param("u", userId)
			.param("d", day)
			.query(Integer.class)
			.single();
	}

	/** Distinct questions first opened (in any session) since {@code since}. */
	public int distinctSince(long userId, Instant since) {
		return jdbc.sql("select count(distinct question) from question_view where user_id = :u and first_at > :since")
			.param("u", userId)
			.param("since", Rows.ts(since))
			.query(Integer.class)
			.single();
	}

	/** Newest first; the cursor is the first_at of the last row. */
	/** Newest first (first_at, then the primary key so equal times keep their order), one numbered page. */
	public List<QuestionView> history(long userId, long offset, int limit) {
		return jdbc.sql("""
				select question, day, first_at, last_at, hits, country, ip_hash, session_hash from question_view
				where user_id = :u
				order by first_at desc, day desc, question, session_hash
				offset :offset limit :limit
				""")
			.param("u", userId)
			.param("offset", offset)
			.param("limit", limit)
			.query((rs, n) -> new QuestionView(rs.getString("question"), Rows.date(rs, "day"),
					Rows.instant(rs, "first_at"), Rows.instant(rs, "last_at"), rs.getInt("hits"),
					rs.getString("country"), shortHash(rs.getString("ip_hash")), shortHash(rs.getString("session_hash"))))
			.list();
	}

	public long historyCount(long userId) {
		return jdbc.sql("select count(*) from question_view where user_id = :u").param("u", userId).query(Long.class).single();
	}

	public int deleteBefore(LocalDate day) {
		return jdbc.sql("delete from question_view where day < :d").param("d", day).update();
	}

	// --- alerts --------------------------------------------------------------------------------------------

	/** @return true if this (user, kind, day) alert is new */
	public boolean addAlert(long userId, AlertKind kind, LocalDate day, String detail) {
		return jdbc.sql("""
				insert into pro_alert (user_id, kind, day, detail) values (:u, :kind, :d, :detail)
				on conflict (user_id, kind, day) do nothing
				""")
			.param("u", userId)
			.param("kind", kind.name())
			.param("d", day)
			.param("detail", detail)
			.update() == 1;
	}

	/** Open alerts first (pinned), then newest first; the keyset is (open, id) after {@code beforeOpen, before}. */
	public List<ProAlert> alerts(boolean openOnly, boolean beforeOpen, Long before, int limit) {
		return jdbc.sql("select x.id, x.kind, x.day, x.detail, x.created_at, x.acknowledged_at, " + Rows.USER_COLUMNS
				+ " from pro_alert x" + Rows.USER_JOIN
				+ " where (not :openOnly or x.acknowledged_at is null)"
				+ " and (cast(:before as bigint) is null or ((case when x.acknowledged_at is null then 1 else 0 end), x.id)"
				+ " < (:beforeOpen, cast(:before as bigint)))"
				+ " order by (case when x.acknowledged_at is null then 1 else 0 end) desc, x.id desc limit :limit")
			.param("openOnly", openOnly)
			.param("beforeOpen", beforeOpen ? 1 : 0)
			.param("before", before)
			.param("limit", limit)
			.query((rs, n) -> new ProAlert(rs.getLong("id"), Rows.user(rs), AlertKind.valueOf(rs.getString("kind")),
					Rows.date(rs, "day"), rs.getString("detail"), Rows.instant(rs, "created_at"),
					Rows.instant(rs, "acknowledged_at")))
			.list();
	}

	public boolean acknowledge(long id, long by, Instant at) {
		return jdbc.sql("update pro_alert set acknowledged_at = :at, acknowledged_by = :by where id = :id and acknowledged_at is null")
			.param("at", Rows.ts(at))
			.param("by", by)
			.param("id", id)
			.update() == 1;
	}

	public boolean alertExists(long id) {
		return jdbc.sql("select exists (select 1 from pro_alert where id = :id)").param("id", id).query(Boolean.class).single();
	}

	public List<ProAlert> undigested(int limit) {
		return jdbc.sql("select x.id, x.kind, x.day, x.detail, x.created_at, x.acknowledged_at, " + Rows.USER_COLUMNS
				+ " from pro_alert x" + Rows.USER_JOIN + " where x.digested_at is null order by x.id limit :limit")
			.param("limit", limit)
			.query((rs, n) -> new ProAlert(rs.getLong("id"), Rows.user(rs), AlertKind.valueOf(rs.getString("kind")),
					Rows.date(rs, "day"), rs.getString("detail"), Rows.instant(rs, "created_at"),
					Rows.instant(rs, "acknowledged_at")))
			.list();
	}

	public void markDigested(Collection<Long> ids, Instant at) {
		if (!ids.isEmpty()) {
			jdbc.sql("update pro_alert set digested_at = :at where id in (:ids)")
				.param("at", Rows.ts(at))
				.param("ids", ids)
				.update();
		}
	}

	private static String shortHash(String hash) {
		return hash == null ? null : hash.substring(0, Math.min(8, hash.length()));
	}

}
