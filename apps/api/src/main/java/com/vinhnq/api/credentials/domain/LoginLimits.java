package com.vinhnq.api.credentials.domain;

import java.time.Duration;

/**
 * Failed password logins allowed per rolling window: per (email, client IP) pair, per client IP, and a higher
 * ceiling per email across all IPs; plus how many verification / reset emails one recipient gets per window. The
 * pair limit (not a plain per-email one) means a stranger guessing from their own IP cannot lock the owner out; the
 * per-email ceiling still stops a guess spread over many IPs (each attempt also needs a Turnstile token when on).
 */
public record LoginLimits(int perEmailAndIp, int perIp, int perEmail, Duration window, int mailsPerWindow) {

	public boolean exceeded(long pairFailures, long ipFailures, long emailFailures) {
		return pairFailures >= perEmailAndIp || ipFailures >= perIp || emailFailures >= perEmail;
	}

}
