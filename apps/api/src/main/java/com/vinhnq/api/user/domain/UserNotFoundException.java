package com.vinhnq.api.user.domain;

/** The session or identity refers to a user that has no app_user row (e.g. deleted). */
public class UserNotFoundException extends RuntimeException {

	public UserNotFoundException(String key) {
		super("No user for " + key);
	}

}
