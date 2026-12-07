package com.vinhnq.api.account.domain;

/** Why an account deletion was refused; {@code code} is the ProblemDetail {@code error} the web maps to copy. */
public class AccountDeletionException extends RuntimeException {

	/** 400: the typed confirmation is not XOA / DELETE. */
	public static final String CONFIRMATION_MISMATCH = "confirmation_mismatch";

	/** 403: a password account sent no password or a wrong one. */
	public static final String WRONG_PASSWORD = "wrong_password";

	/** 403: a Google-only account has not signed in with Google within {@link DeletionRules#REAUTH_MAX_AGE}. */
	public static final String REAUTH_REQUIRED = "reauth_required";

	/** 409: owner / admin accounts must be demoted before they can be deleted. */
	public static final String STAFF_ACCOUNT = "staff_account";

	/** 429: too many wrong passwords (the login limits). */
	public static final String RATE_LIMITED = "rate_limited";

	private final int status;

	private final String code;

	public AccountDeletionException(int status, String code, String message) {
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

}
