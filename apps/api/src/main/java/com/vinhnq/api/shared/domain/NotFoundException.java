package com.vinhnq.api.shared.domain;

/** 404: the thing does not exist. The message is shown to the client as ProblemDetail {@code detail}. */
public class NotFoundException extends RuntimeException {

	public NotFoundException(String message) {
		super(message);
	}

}
