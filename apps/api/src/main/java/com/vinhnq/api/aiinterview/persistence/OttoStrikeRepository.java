package com.vinhnq.api.aiinterview.persistence;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.Optional;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** otto_strike (V95): messages that swore at Otto and were counted. */
@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class OttoStrikeRepository {

	private final JdbcClient jdbc;

	/** When the member was last warned; empty = never. */
	public Optional<Instant> lastAt(long userId) {
		return jdbc.sql("select created_at from otto_strike where user_id = :u order by created_at desc limit 1")
			.param("u", userId)
			.query((rs, n) -> rs.getTimestamp("created_at").toInstant())
			.optional();
	}

	public void add(long userId, String question, Instant at) {
		jdbc.sql("insert into otto_strike (user_id, question, created_at) values (:u, :q, :at)")
			.param("u", userId)
			.param("q", question)
			.param("at", Timestamp.from(at))
			.update();
	}

}
