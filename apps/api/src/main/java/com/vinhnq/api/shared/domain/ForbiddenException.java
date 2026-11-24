package com.vinhnq.api.shared.domain;

/** 403: the actor may not do this. The message is shown to the client as ProblemDetail {@code detail}. */
public class ForbiddenException extends RuntimeException {

	public ForbiddenException(String message) {
		super(message);
	}

}
