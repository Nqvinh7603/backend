package com.vinhnq.api.aiinterview.application;

import com.vinhnq.api.aiinterview.persistence.OttoMessageRepository;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/** Daily, on one replica: deletes "Hỏi Otto" exchanges older than {@code app.ai.otto.retention-days} (30). */
@Slf4j
@Component
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class OttoPurgeJob {

	private final OttoMessageRepository messages;

	private final OttoProperties props;

	private final Clock clock;

	@Scheduled(cron = "${app.ai.otto.purge-cron:0 25 3 * * *}", zone = "Asia/Ho_Chi_Minh")
	@SchedulerLock(name = "otto-purge", lockAtMostFor = "PT10M")
	public void scheduled() {
		run();
	}

	@Transactional
	public int run() {
		Instant cutoff = clock.instant().minus(Duration.ofDays(props.retentionDays()));
		int deleted = messages.purgeBefore(cutoff);
		if (deleted > 0) {
			log.info("Otto: purged {} exchanges older than {} days", deleted, props.retentionDays());
		}
		return deleted;
	}

}
