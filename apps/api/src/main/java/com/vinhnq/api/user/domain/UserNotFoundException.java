package com.vinhnq.api.user.domain;

/** The session refers to a Google identity that has no app_user row (e.g. deleted). */
public class UserNotFoundException extends RuntimeException {

	public UserNotFoundException(String sub) {
		super("No user for sub " + sub);
	}

}
