package com.vinhnq.api.activation.domain;

import java.time.Duration;
import java.time.Instant;

/**
 * Onboarding checklist of a member. {@code visible}: still within the first {@link #WINDOW} after sign-up and not
 * dismissed (a finished list stays visible until the member closes the celebration, which dismisses it).
 */
public record Onboarding(boolean visible, boolean answer, boolean code, boolean simulation, Instant completedAt,
		Instant endsAt) {

	public static final Duration WINDOW = Duration.ofDays(7);

	public int done() {
		return (answer ? 1 : 0) + (code ? 1 : 0) + (simulation ? 1 : 0);
	}

	public boolean completed() {
		return completedAt != null;
	}

}
