package com.vinhnq.api.activation.persistence;

import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Optional;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** upsell_day (V50): the one proactive upsell surface of a member per Vietnam day. */
@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class UpsellRepository {

	private final JdbcClient jdbc;

	/**
	 * Claims the member's day for {@code surface} unless another surface already has it (atomic: two tabs racing for
	 * the day get one winner). @return the surface that holds the day after this call
	 */
	public String claim(long userId, LocalDate day, String surface, Instant at) {
		jdbc.sql("""
				insert into upsell_day (user_id, day, surface, shown_at) values (:u, :d, :s, :at)
				on conflict (user_id, day) do nothing
				""").param("u", userId).param("d", day).param("s", surface).param("at", Timestamp.from(at)).update();
		return holder(userId, day).orElse(surface);
	}

	/** The surface holding the member's day, if any. */
	public Optional<String> holder(long userId, LocalDate day) {
		return jdbc.sql("select surface from upsell_day where user_id = :u and day = :d")
			.param("u", userId)
			.param("d", day)
			.query(String.class)
			.optional();
	}

	/** Drops rows of days before {@code day}. */
	public int deleteBefore(LocalDate day) {
		return jdbc.sql("delete from upsell_day where day < :d").param("d", day).update();
	}

}
