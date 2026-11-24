package com.vinhnq.api.user.domain;

import java.time.Instant;

public record AppUser(long id, String googleSub, String email, String name, String avatarUrl, Role role,
		UserStatus status, Instant createdAt, Instant lastLoginAt) {

	/** First word of the Google display name, for public attribution. */
	public String firstName() {
		return name == null || name.isBlank() ? null : name.strip().split("\\s+")[0];
	}

	public boolean isActive() {
		return status == UserStatus.ACTIVE;
	}

}
