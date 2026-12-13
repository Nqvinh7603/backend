package com.vinhnq.api.pro.application;

import com.vinhnq.api.pro.persistence.SiteProofRepository;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.concurrent.atomic.AtomicReference;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Social proof on /pro and checkout (owner decision 13/12/2026): only real numbers from the database, never invented
 * or rounded up. Four counts, recomputed at most every {@link #TTL}; each is hidden (null) below {@link #FLOOR} so a
 * small number never shows up looking weak.
 */
@Service
@RequiredArgsConstructor
public class SiteProof {

	static final Duration TTL = Duration.ofMinutes(10);

	static final Duration WEEK = Duration.ofDays(7);

	public static final int FLOOR = 20;

	private final SiteProofRepository repository;

	private final Clock clock;

	private final AtomicReference<Cached> cache = new AtomicReference<>();

	/**
	 * @param members active member accounts @param gradedThisWeek answers the AI graded in the last 7 days
	 * @param passedThisWeek exercises / labs passed in the last 7 days @param paidMembers members who ever paid
	 */
	public record Stats(Integer members, Integer gradedThisWeek, Integer passedThisWeek, Integer paidMembers) {
	}

	private record Cached(Stats stats, Instant at) {
	}

	@Transactional(readOnly = true)
	public Stats stats() {
		Instant now = clock.instant();
		Cached cached = cache.get();
		if (cached == null || !cached.at().plus(TTL).isAfter(now)) {
			Instant weekAgo = now.minus(WEEK);
			cached = new Cached(new Stats(shown(repository.members()), shown(repository.gradedSince(weekAgo)),
					shown(repository.passedSince(weekAgo)), shown(repository.paidMembers())), now);
			cache.set(cached);
		}
		return cached.stats();
	}

	/** Drops the cached numbers (tests). */
	void forget() {
		cache.set(null);
	}

	static Integer shown(long count) {
		return count < FLOOR ? null : (int) Math.min(count, Integer.MAX_VALUE);
	}

}
