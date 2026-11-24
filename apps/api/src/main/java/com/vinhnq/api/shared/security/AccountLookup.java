package com.vinhnq.api.shared.security;

import java.util.Optional;

/** Port implemented by the user feature: who is behind a session principal, right now. */
public interface AccountLookup {

	Optional<Account> find(String principalName);

	/** @param role role name without the {@code ROLE_} prefix */
	record Account(String role, boolean active) {
	}

}
