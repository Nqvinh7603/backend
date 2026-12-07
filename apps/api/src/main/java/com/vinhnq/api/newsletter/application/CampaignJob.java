package com.vinhnq.api.newsletter.application;

import java.time.Instant;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Every minute, on one replica: starts scheduled campaigns whose time has come. Idempotent: a campaign is started only
 * while its row (locked {@code FOR UPDATE SKIP LOCKED}) is still SCHEDULED, and starting moves it to SENDING in the
 * same transaction.
 */
@Component
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class CampaignJob {

	private final CampaignService campaigns;

	@Scheduled(cron = "${app.campaign.cron:0 * * * * *}")
	@SchedulerLock(name = "mail-campaigns", lockAtMostFor = "PT5M")
	public void run() {
		campaigns.runDue(Instant.now());
	}

}
