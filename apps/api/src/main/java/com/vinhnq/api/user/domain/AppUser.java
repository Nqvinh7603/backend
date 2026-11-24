package com.vinhnq.api.user.domain;

import com.vinhnq.api.rbac.domain.RoleSummary;
import java.time.Instant;

/**
 * {@code googleSub} is null for password-only accounts; {@code hasPassword} means a password credential exists.
 * {@code notifyNewPosts} is the newsletter opt-in; {@code locale} ({@code vi|en}) the language of mail we send
 * unprompted.
 */
public record AppUser(long id, String googleSub, String email, String name, String avatarUrl, RoleSummary role,
		UserStatus status, Instant createdAt, Instant lastLoginAt, boolean hasPassword, boolean notifyNewPosts,
		String locale) {

	public boolean hasGoogle() {
		return googleSub != null;
	}

	/** First word of the Google display name, for public attribution. */
	public String firstName() {
		return name == null || name.isBlank() ? null : name.strip().split("\\s+")[0];
	}

	public boolean isActive() {
		return status == UserStatus.ACTIVE;
	}

}
