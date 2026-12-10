package com.vinhnq.api.incidentlab.domain;

import java.time.Duration;

/**
 * Score of a resolved attempt, out of 100:
 * <ul>
 * <li>root cause named correctly (one answer per attempt): 30;</li>
 * <li>fixed (every verification check passed in the sandbox): 40;</li>
 * <li>time from start to the first passing verification: 20 within the lab's target minutes, then linearly down to 0
 * at three times the target;</li>
 * <li>hints: 10, minus 3 / 3 / 4 for the first / second / third hint.</li>
 * </ul>
 * Time and hint points need a fix: an abandoned attempt scores 0.
 */
public final class Scoring {

	public static final int ROOT_CAUSE = 30;

	public static final int FIX = 40;

	public static final int TIME = 20;

	public static final int HINTS = 10;

	static final int[] HINT_COST = { 3, 3, 4 };

	private Scoring() {
	}

	public record Score(int total, int rootCause, int fix, int time, int hints) {

		public static final Score ZERO = new Score(0, 0, 0, 0, 0);

	}

	public static Score of(boolean rootCauseCorrect, boolean fixed, Duration toFix, int targetMinutes, int hintsUsed) {
		int rootCause = rootCauseCorrect ? ROOT_CAUSE : 0;
		if (!fixed) {
			return new Score(rootCause, rootCause, 0, 0, 0);
		}
		int time = timePoints(toFix, targetMinutes);
		int hints = HINTS;
		for (int i = 0; i < Math.min(hintsUsed, HINT_COST.length); i++) {
			hints -= HINT_COST[i];
		}
		return new Score(rootCause + FIX + time + hints, rootCause, FIX, time, hints);
	}

	static int timePoints(Duration toFix, int targetMinutes) {
		double target = Math.max(1, targetMinutes) * 60.0;
		double seconds = Math.max(0, toFix.toSeconds());
		if (seconds <= target) {
			return TIME;
		}
		if (seconds >= 3 * target) {
			return 0;
		}
		return (int) Math.round(TIME * (3 * target - seconds) / (2 * target));
	}

}
