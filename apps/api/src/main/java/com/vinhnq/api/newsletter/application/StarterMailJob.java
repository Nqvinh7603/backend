package com.vinhnq.api.newsletter.application;

import java.time.Instant;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Every 10 minutes, on one replica: inside the midday-to-evening window queue the Day-1 / Day-3 mails that fit the
 * daily cap; outside it the run returns at once. Members who study later in the day are skipped by later runs.
 */
@Component
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class StarterMailJob {

	private final StarterMailService starter;

	@Scheduled(cron = "${app.starter-mail.cron:0 */10 * * * *}", zone = "Asia/Ho_Chi_Minh")
	@SchedulerLock(name = "starter-plan-mail", lockAtMostFor = "PT9M")
	public void run() {
		starter.run(Instant.now());
	}

}
