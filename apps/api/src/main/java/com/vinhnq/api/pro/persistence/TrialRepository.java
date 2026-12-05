package com.vinhnq.api.pro.persistence;

import com.vinhnq.api.pro.domain.TrialKind;
import java.time.Instant;
import java.time.LocalDate;
import java.util.EnumMap;
import java.util.Map;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** pro_trial_use: one row per (member, Vietnam day, kind, item). */
@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class TrialRepository {

	private final JdbcClient jdbc;

	public boolean exists(long userId, LocalDate day, TrialKind kind, String item) {
		return existsBetween(userId, day, day, kind, item);
	}

	/** Same item used between both days (a run queued just before midnight is still polled after it). */
	public boolean existsBetween(long userId, LocalDate from, LocalDate to, TrialKind kind, String item) {
		return jdbc.sql("""
				select exists (select 1 from pro_trial_use
				               where user_id = :u and day between :from and :to and kind = :k and item = :i)
				""")
			.param("u", userId)
			.param("from", from)
			.param("to", to)
			.param("k", kind.name())
			.param("i", item)
			.query(Boolean.class)
			.single();
	}

	/** Distinct items per kind on that day (kinds without a use are absent). */
	public Map<TrialKind, Integer> counts(long userId, LocalDate day) {
		Map<TrialKind, Integer> counts = new EnumMap<>(TrialKind.class);
		jdbc.sql("select kind, count(*) as n from pro_trial_use where user_id = :u and day = :d group by kind")
			.param("u", userId)
			.param("d", day)
			.query((rs, n) -> counts.put(TrialKind.valueOf(rs.getString("kind")), rs.getInt("n")))
			.list();
		return counts;
	}

	/** @return true when this call inserted the row (a new item that day) */
	public boolean insert(long userId, LocalDate day, TrialKind kind, String item, Instant now) {
		return jdbc.sql("""
				insert into pro_trial_use (user_id, day, kind, item, first_at) values (:u, :d, :k, :i, :now)
				on conflict (user_id, day, kind, item) do nothing
				""")
			.param("u", userId)
			.param("d", day)
			.param("k", kind.name())
			.param("i", item)
			.param("now", Rows.ts(now))
			.update() == 1;
	}

	public int deleteBefore(LocalDate day) {
		return jdbc.sql("delete from pro_trial_use where day < :d").param("d", day).update();
	}

}
