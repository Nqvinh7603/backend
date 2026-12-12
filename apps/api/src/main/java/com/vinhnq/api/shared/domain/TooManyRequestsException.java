package com.vinhnq.api.shared.domain;

import java.time.Duration;

/** 429 {@code rate_limited}; {@code retryAfter} goes out as Retry-After (whole seconds, at least 1). */
public class TooManyRequestsException extends RuntimeException {

	private final Duration retryAfter;

	public TooManyRequestsException(String message, Duration retryAfter) {
		super(message);
		this.retryAfter = retryAfter;
	}

	public Duration retryAfter() {
		return retryAfter;
	}

}
