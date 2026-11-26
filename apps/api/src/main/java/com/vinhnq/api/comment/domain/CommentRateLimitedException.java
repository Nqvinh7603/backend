package com.vinhnq.api.comment.domain;

import java.time.Duration;

/** 429: too many comments; {@code retryAfter} goes out as Retry-After. */
public class CommentRateLimitedException extends RuntimeException {

	private final Duration retryAfter;

	public CommentRateLimitedException(String message, Duration retryAfter) {
		super(message);
		this.retryAfter = retryAfter;
	}

	public Duration retryAfter() {
		return retryAfter;
	}

}
