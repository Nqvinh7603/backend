package com.vinhnq.api.contribution.domain;

/** {@code code} is the stable error code: rate_limited (per 24 hours) or pending_limit (program, waiting review). */
public class RateLimitExceededException extends RuntimeException {

	private final String code;

	public RateLimitExceededException(int limit) {
		this("rate_limited", "At most " + limit + " contributions per 24 hours");
	}

	private RateLimitExceededException(String code, String message) {
		super(message);
		this.code = code;
	}

	public static RateLimitExceededException pending(int limit) {
		return new RateLimitExceededException("pending_limit",
				"At most " + limit + " contributions can wait for review at the same time");
	}

	public String code() {
		return code;
	}

}
