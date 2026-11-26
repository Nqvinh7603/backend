package com.vinhnq.api.profile.domain;

/** 400 (or 409 for {@code username_taken}) with a stable code. */
public class ProfileException extends RuntimeException {

	private final String code;

	public ProfileException(String code, String message) {
		super(message);
		this.code = code;
	}

	public String code() {
		return code;
	}

}
