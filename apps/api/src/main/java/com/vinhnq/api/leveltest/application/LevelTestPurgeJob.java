package com.vinhnq.api.leveltest.application;

import java.time.Clock;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** Nightly, on one replica: deletes guest level tests nobody claimed within 30 days (no account, nothing to keep). */
@Slf4j
@Component
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class LevelTestPurgeJob {

	private final LevelTestService levelTests;

	private final Clock clock;

	@Scheduled(cron = "${app.level-test.purge-cron:0 50 3 * * *}", zone = "Asia/Ho_Chi_Minh")
	@SchedulerLock(name = "level-test-purge", lockAtMostFor = "PT10M")
	public void scheduled() {
		int deleted = levelTests.purge(clock.instant());
		if (deleted > 0) {
			log.info("level test purge: {} unclaimed guest attempts deleted", deleted);
		}
	}

}
