package com.vinhnq.api.identity.domain;

import java.time.Instant;

/**
 * A sign-in identity linked to a member (user_identity).
 * @param provider {@value #GITHUB} (Google stays on app_user)
 * @param username the provider login at the last sign-in or link, e.g. GitHub {@code octocat}
 * @param emailVerified this identity proved the member's email (same verified address when linked)
 */
public record LinkedIdentity(long userId, String provider, String providerUserId, String username, String avatarUrl,
		boolean emailVerified, Instant linkedAt) {

	public static final String GITHUB = "github";

}
