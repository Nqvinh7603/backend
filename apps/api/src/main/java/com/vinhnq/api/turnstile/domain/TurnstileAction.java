package com.vinhnq.api.turnstile.domain;

/** The {@code action} each form renders its widget with; siteverify must echo the same one back. */
public enum TurnstileAction {

	LOGIN("login"), SIGNUP("signup"), FORGOT_PASSWORD("forgot_password"), RESEND_VERIFICATION("resend_verification");

	private final String value;

	TurnstileAction(String value) {
		this.value = value;
	}

	public String value() {
		return value;
	}

}
