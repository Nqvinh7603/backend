package com.vinhnq.api.content.application;

import com.vinhnq.api.content.persistence.CdnPurgeRepository;
import com.vinhnq.api.content.persistence.CdnPurgeRepository.Pending;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Sends due rows of the purge outbox to the CDN, {@link CdnPurger#MAX_URLS} per call. A failed call is retried
 * with exponential backoff (10 s, 30 s, 90 s … capped at 1 h) and dropped after {@link #MAX_ATTEMPTS}; the admin
 * request that enqueued the rows never waits on the CDN.
 */
@Service
public class CdnPurgeDispatcher {

	static final int MAX_ATTEMPTS = 8;

	private static final Logger log = LoggerFactory.getLogger(CdnPurgeDispatcher.class);

	private final CdnPurgeRepository outbox;

	private final CdnPurger purger;

	CdnPurgeDispatcher(CdnPurgeRepository outbox, CdnPurger purger) {
		this.outbox = outbox;
		this.purger = purger;
	}

	static Duration backoff(int attempts) {
		long seconds = 10L * (long) Math.pow(3, Math.max(0, attempts - 1));
		return Duration.ofSeconds(Math.min(seconds, 3600));
	}

	/** One batch; returns how many rows it handled (a full batch means more may be due). */
	@Transactional
	public int purgeDue() {
		List<Pending> due = outbox.claimDue(CdnPurger.MAX_URLS);
		if (due.isEmpty()) {
			return 0;
		}
		List<Long> ids = due.stream().map(Pending::id).toList();
		if (!purger.enabled()) {
			log.warn("CDN purge skipped for {} URL(s): CF_ZONE_ID / CF_PURGE_TOKEN not set", due.size());
			outbox.delete(ids);
			return due.size();
		}
		try {
			purger.purge(due.stream().map(Pending::url).toList());
			outbox.delete(ids);
		}
		catch (RuntimeException e) {
			Instant now = Instant.now();
			for (Pending row : due) {
				int attempts = row.attempts() + 1;
				if (attempts >= MAX_ATTEMPTS) {
					log.error("CDN purge of {} given up after {} attempts: {}", row.url(), attempts, e.getMessage());
					outbox.delete(List.of(row.id()));
				}
				else {
					outbox.retry(row.id(), attempts, now.plus(backoff(attempts)), e.getMessage());
				}
			}
			log.warn("CDN purge of {} URL(s) failed, will retry: {}", due.size(), e.getMessage());
		}
		return due.size();
	}

}
