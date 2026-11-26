package com.vinhnq.api.pro.domain;

import java.time.Instant;

/**
 * Result of recording a view: allowed with today's distinct count, or blocked by the daily limit until
 * {@code resetAt} (the next local midnight).
 */
public record ViewOutcome(boolean allowed, boolean bypass, int count, int limit, Instant resetAt) {

	public static ViewOutcome blocked(int count, int limit, Instant resetAt) {
		return new ViewOutcome(false, false, count, limit, resetAt);
	}

}
