package com.vinhnq.api.newsletter.application;

import java.time.LocalTime;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * One-time re-engagement mail ({@code app.reengage.*}).
 *
 * @param enabled off = the job does nothing (REENGAGE_ENABLED, default true)
 * @param inactiveDays days since sign-up and since the last activity (REENGAGE_INACTIVE_DAYS, default 3)
 * @param hourlyCap most mails in any rolling hour (REENGAGE_HOURLY_CAP, default 50); every send also stays inside
 * what is left of the bulk daily cap ({@code app.mail.bulk-daily-cap}), so newsletter and re-engagement together never
 * pass it
 * @param windowStart first Vietnam wall-clock time a mail may be queued (default 08:00)
 * @param windowEnd Vietnam wall-clock time from which nothing is queued (default 21:00, exclusive)
 * @param dailyCap most mails in any rolling 24 hours (REENGAGE_DAILY_CAP, default 10)
 */
@ConfigurationProperties("app.reengage")
public record ReengageProperties(Boolean enabled, Integer inactiveDays, Integer hourlyCap, LocalTime windowStart,
		LocalTime windowEnd, Integer dailyCap) {

	public ReengageProperties {
		enabled = enabled == null || enabled;
		inactiveDays = inactiveDays == null ? 3 : Math.max(1, inactiveDays);
		hourlyCap = hourlyCap == null ? 50 : Math.max(0, hourlyCap);
		windowStart = windowStart == null ? LocalTime.of(8, 0) : windowStart;
		dailyCap = dailyCap == null ? 10 : Math.max(0, dailyCap);
		windowEnd = windowEnd == null ? LocalTime.of(21, 0) : windowEnd;
	}

	/** Whether {@code time} (Vietnam wall clock) is inside [windowStart, windowEnd). */
	public boolean inWindow(LocalTime time) {
		return !time.isBefore(windowStart) && time.isBefore(windowEnd);
	}

}
