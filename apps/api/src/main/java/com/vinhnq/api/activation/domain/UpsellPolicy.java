package com.vinhnq.api.activation.domain;

import java.time.Duration;
import java.time.Instant;

/**
 * When a member may see a proactive upsell (one they did not ask for: the offer card on Today, a Pro card inside a
 * review deck, the offer banner): never in the first {@link #QUIET} after sign-up unless they opened Pro content
 * themselves, then at most one surface per Vietnam day. A lock on Pro content the member opened is not proactive and
 * always shows.
 */
public final class UpsellPolicy {

	public static final Duration QUIET = Duration.ofDays(3);

	private UpsellPolicy() {
	}

	/** Still in the quiet period: signed up less than {@link #QUIET} ago and never opened Pro content. */
	public static boolean quiet(Instant createdAt, Instant proOpenedAt, Instant now) {
		return proOpenedAt == null && now.isBefore(createdAt.plus(QUIET));
	}

}
