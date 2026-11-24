package com.vinhnq.api.mail.application;

import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** Drives {@link OutboxDispatcher}; a separate bean so each batch goes through the transactional proxy. */
@Component
class OutboxPoller {

	private static final int MAX_BATCHES_PER_POLL = 10;

	private final OutboxDispatcher dispatcher;

	OutboxPoller(OutboxDispatcher dispatcher) {
		this.dispatcher = dispatcher;
	}

	@Scheduled(fixedDelayString = "${app.mail.poll-interval:5s}", initialDelayString = "${app.mail.poll-interval:5s}")
	void poll() {
		for (int i = 0; i < MAX_BATCHES_PER_POLL && dispatcher.deliverDue() == OutboxDispatcher.BATCH_SIZE; i++) {
			// keep draining while batches come back full
		}
	}

	@Scheduled(cron = "0 17 3 * * *")
	void purge() {
		dispatcher.purgeFinished();
	}

}
