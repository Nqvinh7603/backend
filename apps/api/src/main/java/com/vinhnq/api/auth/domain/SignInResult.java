package com.vinhnq.api.auth.domain;

import com.vinhnq.api.user.domain.AppUser;

/** Outcome of a completed Google or GitHub login, decided by our rules (status, signup mode, invites, linking). */
public sealed interface SignInResult {

	/** @param created this sign-in created the account (first Google sign-in, not a link to an existing one) */
	record SignedIn(AppUser user, boolean created) implements SignInResult {

		public SignedIn(AppUser user) {
			this(user, false);
		}

	}

	/** @param inviteToken the invite the login came from, or null */
	record Rejected(Reason reason, String inviteToken) implements SignInResult {
	}

	enum Reason {

		DISABLED, INVITE_REQUIRED, INVITE_INVALID, EMAIL_MISMATCH,

		/** The email belongs to an account that cannot be linked (other Google identity, or unverified email). */
		ACCOUNT_CONFLICT,

		/**
		 * GitHub: the verified email belongs to an account we cannot link automatically (its email is not verified on
		 * our side, or it has another GitHub account). Sign in the existing way, then link GitHub from the settings.
		 */
		LINK_REQUIRED,

		/** GitHub: not linked yet and the account has no verified primary email, so there is nothing to trust. */
		EMAIL_UNVERIFIED

	}

}
