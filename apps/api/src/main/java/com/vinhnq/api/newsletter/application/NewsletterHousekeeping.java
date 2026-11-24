package com.vinhnq.api.newsletter.application;

import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** Every 10 minutes, on one replica: freeze the counts of campaigns whose mail is all sent or failed. */
@Component
class NewsletterHousekeeping {

	private final NewsletterService newsletter;

	NewsletterHousekeeping(NewsletterService newsletter) {
		this.newsletter = newsletter;
	}

	@Scheduled(cron = "0 */10 * * * *")
	@SchedulerLock(name = "newsletter-finish-campaigns", lockAtMostFor = "PT5M")
	public void finishCompleted() {
		newsletter.finishCompleted();
	}

}
