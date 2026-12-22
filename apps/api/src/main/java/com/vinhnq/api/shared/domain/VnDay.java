package com.vinhnq.api.shared.domain;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;

/** Vietnam calendar days: what "today", "tomorrow" and "due today" mean to a member, whatever the server's zone. */
public final class VnDay {

	public static final ZoneId ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

	private VnDay() {
	}

	public static LocalDate of(Instant now) {
		return LocalDate.ofInstant(now, ZONE);
	}

	public static Instant startOf(LocalDate day) {
		return day.atStartOfDay(ZONE).toInstant();
	}

	/**
	 * Review cards are due from the start of their due day, not from the minute they were last graded: a card is due
	 * when its {@code due} (epoch millis) is before this, the start of tomorrow. Same rule as {@code isDue} in the web
	 * app ({@code features/progress/leitner.ts}).
	 */
	public static long dueBefore(Instant now) {
		return startOf(of(now).plusDays(1)).toEpochMilli();
	}

}
