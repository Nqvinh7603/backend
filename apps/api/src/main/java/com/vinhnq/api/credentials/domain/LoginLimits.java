package com.vinhnq.api.credentials.domain;

import java.time.Duration;

/**
 * Failed password logins allowed per rolling window, per email and per client IP; plus how many verification /
 * reset emails one recipient gets per window.
 */
public record LoginLimits(int perEmail, int perIp, Duration window, int mailsPerWindow) {

	public boolean exceeded(long emailFailures, long ipFailures) {
		return emailFailures >= perEmail || ipFailures >= perIp;
	}

}
