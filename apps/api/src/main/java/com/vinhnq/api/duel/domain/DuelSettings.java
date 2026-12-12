package com.vinhnq.api.duel.domain;

import java.time.Duration;

/**
 * Timings and sizes of a duel.
 * @param questions questions per duel
 * @param questionTime time to answer one question
 * @param revealTime how long the right answer stays on screen before the next question
 * @param countdown "3, 2, 1" before the first question
 * @param reconnectGrace a player gone this long during a game forfeits
 * @param waitingTime a room nobody joined expires after this
 * @param maxTime a room never lives longer than this
 */
public record DuelSettings(int questions, Duration questionTime, Duration revealTime, Duration countdown,
		Duration reconnectGrace, Duration waitingTime, Duration maxTime) {

	/** Points for a right answer: {@value #BASE} plus up to {@value #SPEED_BONUS} for speed (linear in time left). */
	public static final int BASE = 100;

	public static final int SPEED_BONUS = 100;

	public static final DuelSettings DEFAULT = new DuelSettings(5, Duration.ofSeconds(15), Duration.ofSeconds(4),
			Duration.ofSeconds(3), Duration.ofSeconds(20), Duration.ofMinutes(10), Duration.ofMinutes(30));

	/** Points of an answer given {@code millis} after the question was shown. */
	public int points(boolean correct, long millis) {
		if (!correct) {
			return 0;
		}
		long total = questionTime.toMillis();
		long left = Math.max(0, Math.min(total, total - millis));
		return BASE + (int) Math.round((double) SPEED_BONUS * left / total);
	}

}
