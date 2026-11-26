package com.vinhnq.api.profile.application;

import com.vinhnq.api.profile.domain.LeaderboardMetric;
import com.vinhnq.api.profile.domain.LeaderboardPeriod;
import com.vinhnq.api.profile.domain.LeaderboardRow;
import com.vinhnq.api.profile.persistence.ProfileRepository;
import com.vinhnq.api.progress.application.ProgressService;
import com.vinhnq.api.progress.domain.Progress;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Reads the precomputed boards, and rebuilds them: stats of every public profile in batches (one progress query per
 * batch), then the four boards ranked in SQL into leaderboard_entry, all in one transaction.
 */
@Service
public class LeaderboardService {

	public static final int PAGE_SIZE = 20;

	static final int BATCH = 200;

	/** Rows kept per board; deeper positions are not shown. */
	static final int MAX_PER_BOARD = 10_000;

	private static final Logger log = LoggerFactory.getLogger(LeaderboardService.class);

	private final ProfileRepository profiles;

	private final ProgressService progress;

	private final StatsCache cache;

	LeaderboardService(ProfileRepository profiles, ProgressService progress, StatsCache cache) {
		this.profiles = profiles;
		this.progress = progress;
		this.cache = cache;
	}

	public record Page(List<LeaderboardRow> items, Integer nextCursor, Instant computedAt) {
	}

	/** Keyset on position: {@code after} is the last position seen (0 for the first page). */
	@Transactional(readOnly = true)
	public Page page(LeaderboardPeriod period, LeaderboardMetric metric, int after) {
		List<LeaderboardRow> rows = profiles.board(period, metric, Math.max(0, after), PAGE_SIZE + 1);
		Integer next = null;
		if (rows.size() > PAGE_SIZE) {
			rows = rows.subList(0, PAGE_SIZE);
			next = rows.getLast().position();
		}
		Optional<Instant> at = profiles.leaderboardComputedAt();
		return new Page(List.copyOf(rows), next, at.orElse(null));
	}

	/** @return rows written over all boards */
	@Transactional
	public int rebuild(Instant now) {
		long after = 0;
		int users = 0;
		while (true) {
			List<Long> ids = profiles.publicUserIds(after, BATCH);
			if (ids.isEmpty()) {
				break;
			}
			Map<Long, Progress> batch = progress.loadAll(ids);
			for (Long id : ids) {
				cache.store(id, batch.getOrDefault(id, Progress.NONE), now);
			}
			users += ids.size();
			after = ids.getLast();
		}
		profiles.deleteStatsOfPrivate();
		int rows = profiles.rebuildLeaderboard(now, MAX_PER_BOARD);
		log.info("Leaderboard rebuilt: {} public profiles, {} rows", users, rows);
		return rows;
	}

}
