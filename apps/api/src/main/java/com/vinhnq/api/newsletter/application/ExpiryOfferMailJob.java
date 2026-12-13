package com.vinhnq.api.newsletter.application;

import java.time.Instant;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Every 30 minutes, on one replica: queue the trial-expiry offer mails that fit the window and the caps. Each member's
 * mail is claimed with a row update, so two instances during a blue-green switch never send it twice.
 */
@Component
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class ExpiryOfferMailJob {

	private final ExpiryOfferMailService mails;

	@Scheduled(cron = "${app.expiry-offer-mail.cron:0 5/30 * * * *}")
	@SchedulerLock(name = "expiry-offer-mail", lockAtMostFor = "PT10M")
	public void run() {
		mails.run(Instant.now());
	}

}
