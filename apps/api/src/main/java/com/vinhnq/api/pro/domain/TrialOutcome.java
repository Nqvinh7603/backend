package com.vinhnq.api.pro.domain;

import java.time.Instant;

/**
 * Result of asking for a trial use: allowed (this item is unlocked today) or not, with today's distinct uses of this
 * kind, the daily limit and the next Vietnam midnight. {@code pro} = the member has Pro, no trial involved.
 */
public record TrialOutcome(boolean allowed, boolean pro, int used, int limit, Instant resetAt) {

	public static TrialOutcome unlimited() {
		return new TrialOutcome(true, true, 0, 0, null);
	}

	public int remaining() {
		return Math.max(0, limit - used);
	}

}
