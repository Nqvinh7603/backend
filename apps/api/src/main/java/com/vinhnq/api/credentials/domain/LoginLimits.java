package com.vinhnq.api.credentials.domain;

import java.time.Duration;

/** Failed password logins allowed per rolling window, per email and per client IP. */
public final class LoginLimits {

	public static final Duration WINDOW = Duration.ofMinutes(15);

	public static final int PER_EMAIL = 5;

	public static final int PER_IP = 20;

	/** Verification / reset emails per recipient per window. */
	public static final int MAILS_PER_WINDOW = 3;

	private LoginLimits() {
	}

	public static boolean exceeded(long emailFailures, long ipFailures) {
		return emailFailures >= PER_EMAIL || ipFailures >= PER_IP;
	}

}
