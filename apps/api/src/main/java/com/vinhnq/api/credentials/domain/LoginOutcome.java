package com.vinhnq.api.credentials.domain;

import com.vinhnq.api.user.domain.AppUser;

/** Result of a password login; only a correct password reveals Unverified or Disabled. */
public sealed interface LoginOutcome {

	record Success(AppUser user) implements LoginOutcome {
	}

	record InvalidCredentials() implements LoginOutcome {
	}

	record Unverified() implements LoginOutcome {
	}

	record Disabled() implements LoginOutcome {
	}

	record RateLimited() implements LoginOutcome {
	}

}
