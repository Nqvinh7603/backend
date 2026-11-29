package com.vinhnq.api.turnstile.domain;

/**
 * 400: the bot check did not pass. {@code code} is {@code turnstile_required} (no token sent) or
 * {@code turnstile_failed} (Cloudflare refused it, or it was issued for another hostname or form).
 */
public class TurnstileRejectedException extends RuntimeException {

	public static final String REQUIRED = "turnstile_required";

	public static final String FAILED = "turnstile_failed";

	private final String code;

	public TurnstileRejectedException(String code, String message) {
		super(message);
		this.code = code;
	}

	public String code() {
		return code;
	}

}
