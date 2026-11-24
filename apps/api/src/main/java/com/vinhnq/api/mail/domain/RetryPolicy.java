package com.vinhnq.api.mail.domain;

import java.time.Duration;

/** Exponential backoff for outbox delivery: 30s, 1m, 2m, ... capped at 6h; give up after 8 attempts (~2h total). */
public final class RetryPolicy {

	public static final int MAX_ATTEMPTS = 8;

	private static final Duration BASE = Duration.ofSeconds(30);

	private static final Duration CAP = Duration.ofHours(6);

	private RetryPolicy() {
	}

	/** @param attempts attempts made so far, including the one that just failed (≥ 1) */
	public static Duration delayAfter(int attempts) {
		Duration delay = BASE.multipliedBy(1L << Math.min(attempts - 1, 20));
		return delay.compareTo(CAP) > 0 ? CAP : delay;
	}

	public static boolean exhausted(int attempts) {
		return attempts >= MAX_ATTEMPTS;
	}

}
