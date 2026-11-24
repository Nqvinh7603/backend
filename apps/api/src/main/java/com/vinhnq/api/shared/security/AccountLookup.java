package com.vinhnq.api.shared.security;

import java.util.Optional;
import java.util.Set;

/** Port implemented by the user feature: who is behind a session, right now. */
public interface AccountLookup {

	Optional<Account> find(long userId);

	/**
	 * @param role role key without the {@code ROLE_} prefix
	 * @param permissions permission keys of that role, without the {@code PERM_} prefix
	 */
	record Account(String role, Set<String> permissions, boolean active) {

		public Account {
			permissions = Set.copyOf(permissions);
		}

	}

}
