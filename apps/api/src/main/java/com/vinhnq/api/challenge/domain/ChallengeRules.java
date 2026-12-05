package com.vinhnq.api.challenge.domain;

import java.nio.charset.StandardCharsets;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.TemporalAdjusters;
import java.util.List;
import java.util.Set;
import java.util.zip.CRC32;

/**
 * Rules of the daily challenge that need no database. Every date is a Vietnam calendar day: the challenge rolls over
 * at 00:00 Asia/Ho_Chi_Minh for everyone.
 * <ul>
 * <li>Kind by weekday: Mon / Wed / Fri quiz, Tue / Thu code, Sat / Sun an easy quiz (a junior question when the pool
 * has one).</li>
 * <li>Item: a stable hash of the date picks from the pool sorted by slug, skipping items used in the last
 * {@link #NO_REPEAT_DAYS} days while others remain. The pick is stored the first time the day is asked for, so content
 * added later never changes a past or current day.</li>
 * <li>Streak: consecutive days with a done row (an attempt counts), ending today, or yesterday while today is still
 * open.</li>
 * <li>Weekly score (Mon to Sun): 1 point per day done correctly, +0.5 when right on the first try. Kept in halves as
 * an integer ({@code points2}) so sums stay exact. Ties: who reached the score first.</li>
 * </ul>
 */
public final class ChallengeRules {

	public static final ZoneId ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

	public static final int NO_REPEAT_DAYS = 60;

	/** Code exercises longer than this are not "short". */
	public static final int MAX_CODE_MINUTES = 12;

	private ChallengeRules() {
	}

	public static LocalDate day(Instant now) {
		return LocalDate.ofInstant(now, ZONE);
	}

	/** When {@code day} ends in Vietnam (the next challenge opens). */
	public static Instant endOf(LocalDate day) {
		return day.plusDays(1).atStartOfDay(ZONE).toInstant();
	}

	public static boolean isWeekend(LocalDate day) {
		DayOfWeek weekday = day.getDayOfWeek();
		return weekday == DayOfWeek.SATURDAY || weekday == DayOfWeek.SUNDAY;
	}

	public static ChallengeKind kindFor(LocalDate day) {
		DayOfWeek weekday = day.getDayOfWeek();
		return weekday == DayOfWeek.TUESDAY || weekday == DayOfWeek.THURSDAY ? ChallengeKind.CODE : ChallengeKind.QUIZ;
	}

	/** Deterministic pick: same date and same pool, same item. {@code pool} must be sorted and distinct. */
	public static String pick(LocalDate day, List<String> pool, Set<String> recent) {
		if (pool.isEmpty()) {
			throw new IllegalArgumentException("empty pool");
		}
		List<String> fresh = pool.stream().filter(item -> !recent.contains(item)).toList();
		List<String> candidates = fresh.isEmpty() ? pool : fresh;
		return candidates.get(Math.floorMod(hash(day), candidates.size()));
	}

	static int hash(LocalDate day) {
		CRC32 crc = new CRC32();
		crc.update(("daily-challenge:" + day).getBytes(StandardCharsets.UTF_8));
		return (int) crc.getValue();
	}

	/** {@code doneDays}: days with a done row, newest first. */
	public static int streak(List<LocalDate> doneDays, LocalDate today) {
		LocalDate expected = doneDays.contains(today) ? today : today.minusDays(1);
		int streak = 0;
		for (LocalDate day : doneDays) {
			if (day.isAfter(expected)) {
				continue;
			}
			if (!day.equals(expected)) {
				break;
			}
			streak++;
			expected = expected.minusDays(1);
		}
		return streak;
	}

	/** Monday of the ISO week holding {@code day}. */
	public static LocalDate weekStart(LocalDate day) {
		return day.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
	}

	/** Half points of one day: 2 when correct, +1 when right on the first try. */
	public static int points2(boolean correct, boolean firstCorrect) {
		return correct ? (firstCorrect ? 3 : 2) : 0;
	}

	public static double score(long points2) {
		return points2 / 2.0;
	}

}
