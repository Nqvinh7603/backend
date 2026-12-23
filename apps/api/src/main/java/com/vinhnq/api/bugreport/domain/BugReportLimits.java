package com.vinhnq.api.bugreport.domain;

import java.time.Duration;

/** Sizes and rates of the public endpoint (the web dialog checks the same numbers first). */
public final class BugReportLimits {

	public static final int MESSAGE_MIN = 10;

	public static final int MESSAGE_MAX = 2000;

	public static final int EXPECTED_MAX = 2000;

	public static final int STEPS_MAX = 1000;

	public static final int EMAIL_MAX = 254;

	public static final int URL_MAX = 1000;

	public static final int USER_AGENT_MAX = 500;

	public static final int CONSOLE_ERRORS = 5;

	public static final int CONSOLE_ERROR_MAX = 300;

	public static final int NOTE_MAX = 2000;

	/** Raw image bytes; base64 in the JSON body makes it about a third larger. */
	public static final int SCREENSHOT_MAX_BYTES = 2 * 1024 * 1024;

	/** Whole request body: a 2 MB image as base64 (~2.7 MB) plus the text fields. */
	public static final long BODY_MAX_BYTES = 3L * 1024 * 1024;

	/** Reports per hour from one IP, and from one signed-in account. */
	public static final int PER_HOUR = 5;

	public static final Duration WINDOW = Duration.ofHours(1);

	/**
	 * The owner gets at most one mail per this window: the first report of a quiet hour (Resend free quota). Mentor
	 * requests have their own window, so a bug report never holds back the mail about one.
	 */
	public static final Duration MAIL_QUIET = Duration.ofHours(1);

	private BugReportLimits() {
	}

}
