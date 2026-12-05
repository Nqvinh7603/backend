package com.vinhnq.api.newsletter.application;

import java.time.Instant;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Every 15 minutes, on one replica: queue the re-engagement mails that fit the window and the hourly cap. The
 * service also takes a transaction-scoped advisory lock, so two instances during a blue-green switch never overlap.
 */
@Component
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class ReengageJob {

	private final ReengageService reengage;

	@Scheduled(cron = "${app.reengage.cron:0 */15 * * * *}")
	@SchedulerLock(name = "reengage-mail", lockAtMostFor = "PT5M")
	public void run() {
		reengage.run(Instant.now());
	}

}
