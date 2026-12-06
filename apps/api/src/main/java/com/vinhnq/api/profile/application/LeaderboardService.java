package com.vinhnq.api.profile.application;

import com.vinhnq.api.profile.domain.BoardEntry;
import com.vinhnq.api.profile.domain.BoardStanding;
import com.vinhnq.api.profile.domain.LeaderboardMetric;
import com.vinhnq.api.profile.domain.LeaderboardPeriod;
import com.vinhnq.api.profile.domain.LeaderboardRow;
import com.vinhnq.api.profile.domain.ProfileSettings;
import com.vinhnq.api.profile.persistence.ProfileRepository;
import com.vinhnq.api.progress.application.ProgressService;
import com.vinhnq.api.progress.domain.Progress;
import com.vinhnq.api.shared.security.MemberAlias;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Reads the precomputed boards, and rebuilds them. Opt-out since 06/12/2026: every active member with synced progress
 * is ranked unless they hid from the boards; a member without a public profile shows under a keyed alias. The job
 * recomputes stats only where they can have changed (see ProfileJpaRepository#staleUserIds), in batches with one
 * progress query each, then ranks the four boards in SQL into leaderboard_entry, all in one transaction.
 */
@Service
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
@Slf4j
public class LeaderboardService {

	public static final int PAGE_SIZE = 20;

	static final int BATCH = 200;

	/** Rows kept per board; deeper positions are not shown. */
	static final int MAX_PER_BOARD = 10_000;

	/** Weekly boards count progress saved within this window (7 days plus a day of time-zone slack). */
	static final Duration WEEK_WINDOW = Duration.ofDays(8);

	private final ProfileRepository profiles;

	private final ProgressService progress;

	private final StatsCache cache;

	private final MemberAlias aliases;

	public record Page(List<LeaderboardRow> items, Integer nextCursor, Instant computedAt) {
	}

	/**
	 * The signed-in member's own view, to mark their row: their alias, their username when the profile is public,
	 * whether they hid, and where they stand on each board of the last snapshot.
	 */
	public record Me(String alias, String username, boolean hidden, List<BoardStanding> standings) {
	}

	/** Keyset on position: {@code after} is the last position seen (0 for the first page). */
	@Transactional(readOnly = true)
	public Page page(LeaderboardPeriod period, LeaderboardMetric metric, int after) {
		List<BoardEntry> rows = profiles.board(period, metric, Math.max(0, after), PAGE_SIZE + 1);
		Integer next = null;
		if (rows.size() > PAGE_SIZE) {
			rows = rows.subList(0, PAGE_SIZE);
			next = rows.getLast().position();
		}
		Optional<Instant> at = profiles.leaderboardComputedAt();
		return new Page(rows.stream().map(this::row).toList(), next, at.orElse(null));
	}

	@Transactional(readOnly = true)
	public Me me(long userId) {
		ProfileSettings settings = profiles.settings(userId);
		List<BoardStanding> standings = settings.leaderboardHidden() ? List.of() : profiles.standingsOf(userId);
		return new Me(aliases.of(userId), settings.isPublic() ? settings.username() : null,
				settings.leaderboardHidden(), standings);
	}

	/** Public form of a stored row: the name of a public profile, else only the alias. Never the id or email. */
	LeaderboardRow row(BoardEntry e) {
		return e.named() ? new LeaderboardRow(e.position(), e.rank(), e.username(), e.name(), e.avatarUrl(), null, e.value())
				: new LeaderboardRow(e.position(), e.rank(), null, null, null, aliases.of(e.userId()), e.value());
	}

	/** @return rows written over all boards */
	@Transactional
	public int rebuild(Instant now) {
		Instant since = now.minus(WEEK_WINDOW);
		long after = 0;
		int users = 0;
		while (true) {
			List<Long> ids = profiles.staleUserIds(after, since, BATCH);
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
		profiles.deleteStatsOfDisabled();
		int rows = profiles.rebuildLeaderboard(now, since, MAX_PER_BOARD);
		log.info("Leaderboard rebuilt: {} members recomputed, {} rows", users, rows);
		return rows;
	}

}
