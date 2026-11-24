package com.vinhnq.api.shared.domain;

/** 409: clashes with current state. The message is shown to the client as ProblemDetail {@code detail}. */
public class ConflictException extends RuntimeException {

	public ConflictException(String message) {
		super(message);
	}

}
