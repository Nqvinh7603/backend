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
import com.vinhnq.api.shared.domain.ShortName;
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
 * Reads the precomputed boards, and rebuilds them. Opt-out since 06/12/2026: every active non-staff member with synced
 * progress is ranked unless they hid from the boards. Not anonymous: a public profile shows the full name, avatar and a
 * link; any other member the short name (given name + family initial, see {@link ShortName}) and avatar, no link; a
 * keyed alias only when the name is empty. The job recomputes stats only where they can have changed (see
 * ProfileJpaRepository#staleUserIds), in batches with one progress query each, then ranks the four boards in SQL into
 * leaderboard_entry, all in one transaction.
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
	public record Me(String alias, String username, boolean hidden, boolean listed, boolean noticeDismissed,
			List<BoardStanding> standings) {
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
		boolean listed = !settings.leaderboardHidden() && profiles.notStaff(userId);
		return new Me(aliases.of(userId), settings.isPublic() ? settings.username() : null,
				settings.leaderboardHidden(), listed, profiles.noticeDismissed(userId), standings);
	}

	/** "Ẩn tôi" on the one-time notice: off every board at once, and the notice is done. */
	@Transactional
	public void hideAndDismiss(long userId) {
		profiles.hideAndDismiss(userId);
	}

	/** "Đã hiểu": never show the notice again. */
	@Transactional
	public void dismissNotice(long userId) {
		profiles.dismissNotice(userId);
	}

	/**
	 * Public form of a stored row, never the id or email. A public profile: full name, avatar and username (the web
	 * links it). Any other listed member: the short name ({@link ShortName}, "Nguyễn Phương Duy" → "Duy N.") and the
	 * avatar, no username. An empty name: only the keyed alias.
	 */
	LeaderboardRow row(BoardEntry e) {
		boolean named = e.name() != null && !e.name().isBlank();
		String name = !named ? null : e.named() ? e.name() : ShortName.of(e.name());
		return new LeaderboardRow(e.position(), e.rank(), e.named() ? e.username() : null, name,
				named ? e.avatarUrl() : null, aliases.of(e.userId()), e.value());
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
