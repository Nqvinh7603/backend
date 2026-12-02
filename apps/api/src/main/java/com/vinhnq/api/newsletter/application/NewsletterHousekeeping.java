package com.vinhnq.api.newsletter.application;

import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** Every 10 minutes, on one replica: freeze the counts of campaigns whose mail is all sent or failed. */
@Component
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class NewsletterHousekeeping {

	private final NewsletterService newsletter;

	@Scheduled(cron = "0 */10 * * * *")
	@SchedulerLock(name = "newsletter-finish-campaigns", lockAtMostFor = "PT5M")
	public void finishCompleted() {
		newsletter.finishCompleted();
	}

}
