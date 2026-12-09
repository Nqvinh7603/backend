package com.vinhnq.api.leveltest.domain;

/** Too many level tests started from one address in the last hour (code {@code rate_limited}, HTTP 429). */
public class LevelTestRateLimitedException extends RuntimeException {

	public LevelTestRateLimitedException(int limit) {
		super("At most " + limit + " level tests per hour from one address");
	}

}
