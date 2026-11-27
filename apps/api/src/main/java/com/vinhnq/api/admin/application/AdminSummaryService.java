package com.vinhnq.api.admin.application;

import com.vinhnq.api.admin.domain.AdminSummary;
import com.vinhnq.api.admin.domain.SummaryCounts;
import com.vinhnq.api.admin.persistence.SummaryRepository;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Set;
import org.springframework.stereotype.Service;

/**
 * Counts for the admin overview and the section badges. The badges are polled on every admin page, so the counts are
 * read at most once per {@link #TTL} per replica and shared by every admin; each caller then gets only the numbers its
 * permissions allow. A badge may lag an action by up to the TTL.
 */
@Service
public class AdminSummaryService {

	public static final Duration TTL = Duration.ofSeconds(30);

	private final SummaryRepository repository;

	private final Clock clock;

	private volatile Snapshot snapshot;

	AdminSummaryService(SummaryRepository repository) {
		this.repository = repository;
		this.clock = Clock.systemUTC();
	}

	public AdminSummary summaryFor(Set<String> permissions) {
		return counts().visibleTo(permissions);
	}

	/** Drops the cached counts (tests, or after an action that wants a fresh badge). */
	public void evict() {
		snapshot = null;
	}

	private SummaryCounts counts() {
		Instant now = clock.instant();
		Snapshot current = snapshot;
		if (current != null && now.isBefore(current.expiresAt())) {
			return current.counts();
		}
		// Two admins missing the cache at once both read: cheaper than a lock for a handful of indexed counts.
		SummaryCounts fresh = repository.counts();
		snapshot = new Snapshot(fresh, now.plus(TTL));
		return fresh;
	}

	private record Snapshot(SummaryCounts counts, Instant expiresAt) {
	}

}
