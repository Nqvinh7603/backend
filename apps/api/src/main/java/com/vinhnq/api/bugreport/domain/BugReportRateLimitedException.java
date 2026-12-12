package com.vinhnq.api.bugreport.domain;

/** 429 {@code rate_limited}: more than {@link BugReportLimits#PER_HOUR} reports in an hour from this IP or account. */
public class BugReportRateLimitedException extends RuntimeException {

	public BugReportRateLimitedException() {
		super("At most " + BugReportLimits.PER_HOUR + " reports per hour");
	}

}
