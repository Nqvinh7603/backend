package com.vinhnq.api.newsletter.application;

import java.time.LocalTime;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Evening review reminder ({@code app.review-reminder.*}).
 *
 * @param enabled off = the job does nothing (REVIEW_REMINDER_ENABLED, default true)
 * @param windowStart first Vietnam wall-clock time a reminder may be queued (default 19:30)
 * @param windowEnd Vietnam wall-clock time from which nothing is queued (default 21:00, exclusive): a run that finds
 * no room left under the daily cap leaves the rest for the next run inside the window, never for late at night
 * @param dailyCap most reminders a Vietnam day (REVIEW_REMINDER_DAILY_CAP, default 20)
 */
@ConfigurationProperties("app.review-reminder")
public record ReviewReminderProperties(Boolean enabled, LocalTime windowStart, LocalTime windowEnd, Integer dailyCap) {

	public ReviewReminderProperties {
		enabled = enabled == null || enabled;
		windowStart = windowStart == null ? LocalTime.of(19, 30) : windowStart;
		windowEnd = windowEnd == null ? LocalTime.of(21, 0) : windowEnd;
		dailyCap = dailyCap == null ? 20 : Math.max(0, dailyCap);
	}

	/** Whether {@code time} (Vietnam wall clock) is inside [windowStart, windowEnd). */
	public boolean inWindow(LocalTime time) {
		return !time.isBefore(windowStart) && time.isBefore(windowEnd);
	}

}
