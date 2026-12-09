package com.vinhnq.api.leveltest.application;

import java.time.Clock;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Monday 09:00 Vietnam time, on one replica: the top 3 of last week's level test board get one more month of Pro.
 * Safe to run again (and runs again harmlessly every Monday hour it is retried): given ranks are skipped.
 */
@Slf4j
@Component
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class LevelTestPrizeJob {

	private final LevelTestBoard board;

	private final Clock clock;

	@Scheduled(cron = "${app.level-test.prize-cron:0 0 9 * * MON}", zone = "Asia/Ho_Chi_Minh")
	@SchedulerLock(name = "level-test-prizes", lockAtMostFor = "PT10M")
	public void scheduled() {
		int given = board.award(LevelTestBoard.previousWeek(clock.instant()), clock.instant());
		if (given > 0) {
			log.info("level test prizes: {} given for last week", given);
		}
	}

}
