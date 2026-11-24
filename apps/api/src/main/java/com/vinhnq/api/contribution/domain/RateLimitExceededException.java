package com.vinhnq.api.contribution.domain;

public class RateLimitExceededException extends RuntimeException {

	public RateLimitExceededException(int limit) {
		super("At most " + limit + " contributions per 24 hours");
	}

}
