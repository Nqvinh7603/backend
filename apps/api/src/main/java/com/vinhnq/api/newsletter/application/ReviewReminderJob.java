package com.vinhnq.api.newsletter.application;

import java.time.Instant;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Every 10 minutes, on one replica: inside the evening window (19:30–21:00 Vietnam time by default) queue the review
 * reminders that fit the daily cap; outside it the run returns at once. The first run at 19:30 does the work, later
 * runs only pick up members who became due or whom the cap held back.
 */
@Component
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class ReviewReminderJob {

	private final ReviewReminderService reminders;

	@Scheduled(cron = "${app.review-reminder.cron:0 */10 * * * *}", zone = "Asia/Ho_Chi_Minh")
	@SchedulerLock(name = "review-reminder-mail", lockAtMostFor = "PT9M")
	public void run() {
		reminders.run(Instant.now());
	}

}
