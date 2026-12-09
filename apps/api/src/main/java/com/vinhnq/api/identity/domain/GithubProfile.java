package com.vinhnq.api.identity.domain;

import java.util.Locale;
import java.util.Objects;

/**
 * Who GitHub says signed in. {@code id} (GitHub's numeric user id) is the stable key: the {@code login} can be renamed.
 * {@code verifiedEmail} is the account's primary email only when GitHub marks it verified (GET /user/emails), else
 * null: an unverified address is never read, let alone trusted.
 */
public record GithubProfile(String id, String login, String name, String avatarUrl, String verifiedEmail) {

	public GithubProfile {
		Objects.requireNonNull(id, "id");
		Objects.requireNonNull(login, "login");
		verifiedEmail = verifiedEmail == null || verifiedEmail.isBlank() ? null
				: verifiedEmail.strip().toLowerCase(Locale.ROOT);
	}

	public boolean hasVerifiedEmail(String expected) {
		return verifiedEmail != null && expected != null && verifiedEmail.equals(expected.toLowerCase(Locale.ROOT));
	}

	/** Display name for a new account: the GitHub name, or the login when the profile has none. */
	public String displayName() {
		return name == null || name.isBlank() ? login : name.strip();
	}

}
