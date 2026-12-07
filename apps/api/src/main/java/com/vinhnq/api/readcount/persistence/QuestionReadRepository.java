package com.vinhnq.api.readcount.persistence;

import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** question_read (V35): one row per signed-in member, question and Vietnam day. */
@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class QuestionReadRepository {

	private final JdbcClient jdbc;

	/** Distinct questions this member read on {@code day}. */
	public int countOn(long userId, LocalDate day) {
		return jdbc.sql("select count(*) from question_read where user_id = :u and day = :d")
			.param("u", userId)
			.param("d", day)
			.query(Integer.class)
			.single();
	}

	/** @return true when this member had not read this question yet today */
	public boolean insert(long userId, LocalDate day, String question, Instant now) {
		return jdbc.sql("""
				insert into question_read (user_id, day, question, first_at) values (:u, :d, :q, :now)
				on conflict (user_id, day, question) do nothing
				""")
			.param("u", userId)
			.param("d", day)
			.param("q", question)
			.param("now", Timestamp.from(now))
			.update() == 1;
	}

	/** Drops rows of days before {@code day}. */
	public int deleteBefore(LocalDate day) {
		return jdbc.sql("delete from question_read where day < :d").param("d", day).update();
	}

}
