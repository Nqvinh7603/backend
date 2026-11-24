package com.vinhnq.api.user.domain;

import java.util.Locale;
import java.util.Objects;

/**
 * Identity claims received from Google at sign-in; {@code sub} is the stable key. Only a verified email may be
 * trusted for invites and owner bootstrap.
 */
public record GoogleProfile(String sub, String email, String name, String avatarUrl, boolean emailVerified) {

	public GoogleProfile {
		Objects.requireNonNull(sub, "sub");
	}

	public boolean hasVerifiedEmail(String expected) {
		return emailVerified && email != null && email.toLowerCase(Locale.ROOT).equals(expected);
	}

}
