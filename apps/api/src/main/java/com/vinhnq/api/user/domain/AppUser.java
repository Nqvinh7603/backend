package com.vinhnq.api.user.domain;

import com.vinhnq.api.rbac.domain.RoleSummary;
import java.time.Instant;

/**
 * {@code googleSub} is null for password-only accounts; {@code hasPassword} means a password credential exists.
 * {@code notifyNewPosts} is the newsletter opt-in; {@code locale} ({@code vi|en}) the language of mail we send
 * unprompted. {@code marketingConsentAt} / {@code marketingConsentSource} ({@code signup|signup_reminder|prompt|checkout|paywall|settings}) are the
 * explicit consent to marketing email (null = never given, or withdrawn). Mail does not wait for it: study and
 * marketing mail goes to everyone without a {@code marketingOptOutAt}. {@code marketingPromptDismissedAt}: when a
 * consent prompt of the older web was declined.
 */
public record AppUser(long id, String googleSub, String email, String name, String avatarUrl, RoleSummary role,
		UserStatus status, Instant createdAt, Instant lastLoginAt, boolean hasPassword, boolean notifyNewPosts,
		String locale, Instant marketingConsentAt, String marketingConsentSource, Instant marketingOptOutAt,
		Instant marketingPromptDismissedAt) {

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
