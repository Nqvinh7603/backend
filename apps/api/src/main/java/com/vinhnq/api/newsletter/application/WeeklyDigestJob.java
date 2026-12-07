package com.vinhnq.api.newsletter.application;

import java.time.Instant;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Monday evenings every 10 minutes, on one replica: the first run at 19:30 does the work, later ones pick up members
 * the bulk cap held back. Outside the window, or while switched off, the run returns at once.
 */
@Component
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class WeeklyDigestJob {

	private final WeeklyDigestService digests;

	@Scheduled(cron = "${app.weekly-digest.cron:0 */10 19-20 * * MON}", zone = "Asia/Ho_Chi_Minh")
	@SchedulerLock(name = "weekly-digest-mail", lockAtMostFor = "PT9M")
	public void run() {
		digests.run(Instant.now());
	}

}
