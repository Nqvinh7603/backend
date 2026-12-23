package com.vinhnq.api.pro.domain;

/**
 * A Pro rule refused the request; {@code code} is the stable ProblemDetail {@code error} and {@code status} the
 * HTTP status (403 pro_required / max_required / course_required, 409 pro_request_open / already_pro / already_lifetime / order_open / not_open / notebook_owned / course_owned, 429 rate_limited,
 * 503 payments_disabled).
 */
public class ProException extends RuntimeException {

	private final int status;

	private final String code;

	public ProException(int status, String code, String message) {
		super(message);
		this.status = status;
		this.code = code;
	}

	public int status() {
		return status;
	}

	public String code() {
		return code;
	}

	public static ProException proRequired() {
		return new ProException(403, "pro_required", "This needs SteelReed Pro");
	}

	/** A Max-only question (content access max) for a member who does not read those: Pro alone is not enough. */
	public static ProException maxRequired() {
		return new ProException(403, "max_required", "This question is part of SteelReed Pro Max");
	}

	/** Same code as {@link #proRequired()} (clients already handle it); the message tells the trial is used up. */
	public static ProException trialUsedUp() {
		return new ProException(403, "pro_required", "Today's Pro trial is used up");
	}

}
