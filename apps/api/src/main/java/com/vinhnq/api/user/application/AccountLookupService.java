package com.vinhnq.api.user.application;

import com.vinhnq.api.shared.security.AccountLookup;
import com.vinhnq.api.user.persistence.UserRepository;
import java.util.Optional;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Session principal name is the Google {@code sub}. */
@Service
class AccountLookupService implements AccountLookup {

	private final UserRepository users;

	AccountLookupService(UserRepository users) {
		this.users = users;
	}

	@Override
	@Transactional(readOnly = true)
	public Optional<Account> find(String principalName) {
		return users.findByGoogleSub(principalName).map(u -> new Account(u.role().name(), u.isActive()));
	}

}
