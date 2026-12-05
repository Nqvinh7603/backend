package com.vinhnq.api.pro.domain;

import java.time.Instant;

/**
 * Result of recording a view: allowed with today's distinct count, or blocked by the daily limit until
 * {@code resetAt} (the next local midnight). {@code trial}: a member without Pro opened it with a trial use (count and
 * limit are then the trial's).
 */
public record ViewOutcome(boolean allowed, boolean bypass, int count, int limit, Instant resetAt, boolean trial) {

	public ViewOutcome(boolean allowed, boolean bypass, int count, int limit, Instant resetAt) {
		this(allowed, bypass, count, limit, resetAt, false);
	}

	public static ViewOutcome blocked(int count, int limit, Instant resetAt) {
		return new ViewOutcome(false, false, count, limit, resetAt);
	}

	public static ViewOutcome trial(TrialOutcome outcome) {
		return new ViewOutcome(true, false, outcome.used(), outcome.limit(), outcome.resetAt(), true);
	}

}
