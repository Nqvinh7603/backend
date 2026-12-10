package com.vinhnq.api.newsletter.application;

import java.time.LocalTime;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Day-1 / Day-3 "3 câu hôm nay" mail ({@code app.starter-mail.*}).
 *
 * @param enabled off = the job does nothing (STARTER_MAIL_ENABLED, default true)
 * @param windowStart first Vietnam wall-clock time a mail may be queued (default 11:30: after the morning, so a member
 * who already studied today is skipped)
 * @param windowEnd Vietnam wall-clock time from which nothing is queued (default 20:00, exclusive)
 * @param pageSize members read per keyset page (default 200)
 */
@ConfigurationProperties("app.starter-mail")
public record StarterMailProperties(Boolean enabled, LocalTime windowStart, LocalTime windowEnd, Integer pageSize) {

	public StarterMailProperties {
		enabled = enabled == null || enabled;
		windowStart = windowStart == null ? LocalTime.of(11, 30) : windowStart;
		windowEnd = windowEnd == null ? LocalTime.of(20, 0) : windowEnd;
		pageSize = pageSize == null ? 200 : Math.max(1, pageSize);
	}

	/** Whether {@code time} (Vietnam wall clock) is inside [windowStart, windowEnd). */
	public boolean inWindow(LocalTime time) {
		return !time.isBefore(windowStart) && time.isBefore(windowEnd);
	}

}
