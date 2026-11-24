package com.vinhnq.api.shared.security;

import java.util.Optional;

/** Port implemented by the user feature: who is behind a session, right now. */
public interface AccountLookup {

	Optional<Account> find(long userId);

	/** @param role role name without the {@code ROLE_} prefix */
	record Account(String role, boolean active) {
	}

}
