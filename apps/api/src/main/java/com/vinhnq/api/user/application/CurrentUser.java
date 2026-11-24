package com.vinhnq.api.user.application;

import com.vinhnq.api.user.domain.AppUser;
import org.springframework.security.oauth2.core.user.OAuth2User;
import org.springframework.stereotype.Component;

/** Resolves the signed-in Google principal to our user. */
@Component
public class CurrentUser {

	private final UserService users;

	CurrentUser(UserService users) {
		this.users = users;
	}

	public AppUser of(OAuth2User principal) {
		return users.requireBySub(principal.getAttribute("sub"));
	}

}
