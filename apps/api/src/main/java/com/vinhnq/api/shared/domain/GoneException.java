package com.vinhnq.api.shared.domain;

/** 410: existed but is no longer usable. The message is shown to the client as ProblemDetail {@code detail}. */
public class GoneException extends RuntimeException {

	public GoneException(String message) {
		super(message);
	}

}
