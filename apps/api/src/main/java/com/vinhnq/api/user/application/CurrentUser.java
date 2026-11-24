package com.vinhnq.api.user.application;

import com.vinhnq.api.shared.security.SessionUser;
import com.vinhnq.api.user.domain.AppUser;
import org.springframework.stereotype.Component;

/** Resolves the session principal to our user. */
@Component
public class CurrentUser {

	private final UserService users;

	CurrentUser(UserService users) {
		this.users = users;
	}

	public AppUser of(SessionUser principal) {
		return users.requireById(principal.id());
	}

}
