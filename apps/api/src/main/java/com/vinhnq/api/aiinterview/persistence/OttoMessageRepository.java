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
			String outcome, Instant at, boolean named) {
		jdbc.sql("""
				insert into otto_message (user_id, lang, tier, question, answer, sources, outcome, created_at, named)
				values (:u, :l, :t, :q, :a, :s, :o, :at, :n)
				""")
			.param("u", userId)
			.param("l", lang)
			.param("t", tier)
			.param("q", question)
			.param("a", answer == null ? null : answer.substring(0, Math.min(8000, answer.length())))
			.param("s", sources.substring(0, Math.min(1000, sources.length())))
			.param("o", outcome)
			.param("at", Timestamp.from(at))
			.param("n", named)
			.update();
	}

	/** Newest first, keyset by id ({@code before} = 0: from the newest). The member: only on named questions, if asked for. */
	public List<OttoSample> samples(long before, int limit, boolean withMember) {
		return jdbc.sql("""
				select m.id, m.lang, m.tier, m.question, m.answer, m.sources, m.outcome, m.created_at, u.id as member_id, u.name
				from otto_message m left join app_user u on u.id = m.user_id and m.named and :w
				where (:b = 0 or m.id < :b) order by m.id desc limit :l
				""")
			.param("b", before)
			.param("l", limit)
			.param("w", withMember)
			.query((rs, n) -> new OttoSample(rs.getLong("id"), rs.getString("lang"), rs.getString("tier"),
					rs.getString("question"), rs.getString("answer"), rs.getString("sources"), rs.getString("outcome"),
					rs.getTimestamp("created_at").toInstant(), rs.getObject("member_id", Long.class),
					rs.getString("name")))
			.list();
	}

	public int purgeBefore(Instant cutoff) {
		return jdbc.sql("delete from otto_message where created_at < :c").param("c", Timestamp.from(cutoff)).update();
	}

}
