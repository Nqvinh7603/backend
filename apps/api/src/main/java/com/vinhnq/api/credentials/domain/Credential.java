package com.vinhnq.api.credentials.domain;

import java.time.Instant;

/** A password for a user; {@code verifiedAt} is null until the email link is clicked. */
public record Credential(long userId, String passwordHash, Instant verifiedAt) {

	public boolean isVerified() {
		return verifiedAt != null;
	}

}
