package com.vinhnq.api.aiinterview.persistence;

import com.vinhnq.api.aiinterview.domain.OttoSample;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** otto_message (V69): "Hỏi Otto" questions and answers, kept 30 days for quality review. */
@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class OttoMessageRepository {

	private final JdbcClient jdbc;

	public void save(long userId, String lang, String tier, String question, String answer, String sources,
			String outcome, Instant at) {
		jdbc.sql("""
				insert into otto_message (user_id, lang, tier, question, answer, sources, outcome, created_at)
				values (:u, :l, :t, :q, :a, :s, :o, :at)
				""")
			.param("u", userId)
			.param("l", lang)
			.param("t", tier)
			.param("q", question)
			.param("a", answer == null ? null : answer.substring(0, Math.min(8000, answer.length())))
			.param("s", sources.substring(0, Math.min(1000, sources.length())))
			.param("o", outcome)
			.param("at", Timestamp.from(at))
			.update();
	}

	/** Newest first, keyset by id ({@code before} = 0: from the newest). */
	public List<OttoSample> samples(long before, int limit) {
		return jdbc.sql("""
				select id, lang, tier, question, answer, sources, outcome, created_at from otto_message
				where (:b = 0 or id < :b) order by id desc limit :l
				""")
			.param("b", before)
			.param("l", limit)
			.query((rs, n) -> new OttoSample(rs.getLong("id"), rs.getString("lang"), rs.getString("tier"),
					rs.getString("question"), rs.getString("answer"), rs.getString("sources"), rs.getString("outcome"),
					rs.getTimestamp("created_at").toInstant()))
			.list();
	}

	public int purgeBefore(Instant cutoff) {
		return jdbc.sql("delete from otto_message where created_at < :c").param("c", Timestamp.from(cutoff)).update();
	}

}
