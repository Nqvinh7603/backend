package com.vinhnq.api.leveltest.domain;

import java.time.Instant;

/** The member's tier allows no new attempt before {@code nextStartAt} (code {@code level_test_limit}, HTTP 429). */
public class LevelTestLimitException extends RuntimeException {

	private final transient Instant nextStartAt;

	public LevelTestLimitException(Instant nextStartAt) {
		super("Next level test from " + nextStartAt);
		this.nextStartAt = nextStartAt;
	}

	public Instant nextStartAt() {
		return nextStartAt;
	}

}
