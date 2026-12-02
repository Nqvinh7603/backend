package com.vinhnq.api.mail.application;

import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Drives {@link OutboxDispatcher}; a separate bean so each batch goes through the transactional proxy. ShedLock keeps
 * a single poller active across replicas; SKIP LOCKED in the claim query stays as the second line of defence.
 */
@Component
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class OutboxPoller {

	private static final int MAX_BATCHES_PER_POLL = 10;

	private final OutboxDispatcher dispatcher;

	@Scheduled(fixedDelayString = "${app.mail.poll-interval:5s}", initialDelayString = "${app.mail.poll-interval:5s}")
	@SchedulerLock(name = "mail-outbox-poll", lockAtMostFor = "PT2M")
	public void poll() {
		int batch = dispatcher.batchSize();
		for (int i = 0; i < MAX_BATCHES_PER_POLL && dispatcher.deliverDue() == batch; i++) {
			// keep draining while batches come back full
		}
	}

	@Scheduled(cron = "0 17 3 * * *")
	@SchedulerLock(name = "mail-outbox-purge", lockAtMostFor = "PT10M")
	public void purge() {
		dispatcher.purgeFinished();
	}

}
