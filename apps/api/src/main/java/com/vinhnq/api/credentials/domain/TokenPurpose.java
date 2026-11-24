package com.vinhnq.api.credentials.domain;

import java.time.Duration;

/** One-time email tokens; each is stored hashed, used at most once. */
public enum TokenPurpose {

	VERIFY_EMAIL(Duration.ofHours(24)), RESET_PASSWORD(Duration.ofHours(1));

	private final Duration ttl;

	TokenPurpose(Duration ttl) {
		this.ttl = ttl;
	}

	public Duration ttl() {
		return ttl;
	}

}
