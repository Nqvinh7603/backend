package com.vinhnq.api.user.application;

import com.vinhnq.api.shared.security.AccountLookup;
import com.vinhnq.api.user.persistence.UserRepository;
import java.util.Optional;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Backs the per-request role/status check in the security filter chain. */
@Service
class AccountLookupService implements AccountLookup {

	private final UserRepository users;

	AccountLookupService(UserRepository users) {
		this.users = users;
	}

	@Override
	@Transactional(readOnly = true)
	public Optional<Account> find(long userId) {
		return users.findById(userId).map(u -> new Account(u.role().name(), u.isActive()));
	}

}
