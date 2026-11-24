package com.vinhnq.api.auth.domain;

import com.vinhnq.api.user.domain.AppUser;

/** Outcome of a completed Google login, decided by our rules (status, signup mode, invites). */
public sealed interface SignInResult {

	record SignedIn(AppUser user) implements SignInResult {
	}

	/** @param inviteToken the invite the login came from, or null */
	record Rejected(Reason reason, String inviteToken) implements SignInResult {
	}

	enum Reason {

		DISABLED, INVITE_REQUIRED, INVITE_INVALID, EMAIL_MISMATCH,

		/** The email belongs to an account that cannot be linked (other Google identity, or unverified email). */
		ACCOUNT_CONFLICT

	}

}
