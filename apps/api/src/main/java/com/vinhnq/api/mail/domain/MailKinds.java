package com.vinhnq.api.mail.domain;

/** Values of {@link MailMessage#kind()}: per-recipient throttling counts messages of one kind. */
public final class MailKinds {

	public static final String VERIFY_EMAIL = "verify_email";

	public static final String RESET_PASSWORD = "reset_password";

	public static final String INVITE = "invite";

	public static final String NEW_POST = "new_post";

	private MailKinds() {
	}

}
