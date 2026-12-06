package com.vinhnq.api.readcount.application;

import com.vinhnq.api.readcount.persistence.ReadCountRepository;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Every 10 minutes, on one replica: add the post_read rows written since the last run to post_read_total
 * (incremental, by id watermark, so the work is proportional to new reads) and drop rolled-up rows of old days.
 * Rows younger than {@link #SETTLE} wait for the next run, so a slow insert committing after a newer id is never
 * skipped.
 */
@Slf4j
@Component
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class ReadCountJob {

	static final Duration SETTLE = Duration.ofMinutes(1);

	private final ReadCountRepository reads;

	private final ReadCountProperties properties;

	@Scheduled(cron = "${app.read-count.cron:0 */10 * * * *}")
	@SchedulerLock(name = "post-read-rollup", lockAtMostFor = "PT5M")
	public void scheduled() {
		run(Instant.now());
	}

	/** @return number of posts whose total changed */
	@Transactional
	public int run(Instant now) {
		long after = reads.lockWatermark();
		long upTo = reads.settledMaxId(after, now.minus(SETTLE));
		int changed = 0;
		if (upTo > after) {
			changed = reads.addToTotals(after, upTo, now);
			reads.moveWatermark(upTo, now);
		}
		LocalDate keepFrom = LocalDate.ofInstant(now.minus(properties.retention()), ReadCountService.DAY_ZONE);
		int purged = reads.purge(keepFrom, upTo);
		if (changed > 0 || purged > 0) {
			log.info("post reads: {} posts updated, {} old rows purged", changed, purged);
		}
		return changed;
	}

}
