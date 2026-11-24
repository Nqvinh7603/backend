package com.vinhnq.api.credentials.domain;

import com.vinhnq.api.user.domain.AppUser;

public sealed interface VerifyOutcome {

	record Verified(AppUser user) implements VerifyOutcome {
	}

	/** Unknown, expired or already used token. */
	record Invalid() implements VerifyOutcome {
	}

	record Disabled() implements VerifyOutcome {
	}

}
