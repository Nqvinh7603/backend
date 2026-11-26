package com.vinhnq.api.content.application;

import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** Drives the purge outbox and the scheduled-publish check; ShedLock keeps one runner across API replicas. */
@Component
public class CdnPurgePoller {

	private static final int MAX_BATCHES_PER_POLL = 10;

	private final CdnPurgeDispatcher dispatcher;

	private final ContentStatusService content;

	CdnPurgePoller(CdnPurgeDispatcher dispatcher, ContentStatusService content) {
		this.dispatcher = dispatcher;
		this.content = content;
	}

	@Scheduled(fixedDelayString = "${app.cdn.poll-interval:5s}", initialDelayString = "${app.cdn.poll-interval:5s}")
	@SchedulerLock(name = "cdn-purge-poll", lockAtMostFor = "PT2M")
	public void poll() {
		for (int i = 0; i < MAX_BATCHES_PER_POLL && dispatcher.purgeDue() == CdnPurger.MAX_URLS; i++) {
			// keep draining while batches come back full
		}
	}

	/** Items whose publish time just passed: purge their URLs like an edit would. */
	@Scheduled(fixedDelayString = "${app.cdn.schedule-interval:30s}", initialDelayString = "${app.cdn.schedule-interval:30s}")
	@SchedulerLock(name = "content-schedule-purge", lockAtMostFor = "PT5M")
	public void schedules() {
		content.enqueueDueSchedules();
	}

}
