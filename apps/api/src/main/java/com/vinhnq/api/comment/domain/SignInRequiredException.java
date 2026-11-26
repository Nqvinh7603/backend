package com.vinhnq.api.comment.domain;

/** 401: question threads are only readable when signed in, like the question pages themselves. */
public class SignInRequiredException extends RuntimeException {

	public SignInRequiredException() {
		super("Sign in required");
	}

}
