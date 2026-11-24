package com.vinhnq.api.shared.domain;

/** 400: input that passed shape validation but breaks a domain rule. */
public class InvalidInputException extends RuntimeException {

	public InvalidInputException(String message) {
		super(message);
	}

}
