package com.vinhnq.api.profile.application;

import java.time.Instant;
import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** Every 15 minutes, on one replica (ShedLock): recompute stats of public profiles and the leaderboard snapshot. */
@Component
class LeaderboardJob {

	private final LeaderboardService leaderboard;

	LeaderboardJob(LeaderboardService leaderboard) {
		this.leaderboard = leaderboard;
	}

	@Scheduled(cron = "${app.leaderboard.cron:0 */15 * * * *}")
	@SchedulerLock(name = "leaderboard-rebuild", lockAtMostFor = "PT10M", lockAtLeastFor = "PT1M")
	public void rebuild() {
		leaderboard.rebuild(Instant.now());
	}

}
