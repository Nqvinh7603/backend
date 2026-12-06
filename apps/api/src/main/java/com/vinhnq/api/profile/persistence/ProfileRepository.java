package com.vinhnq.api.profile.persistence;

import com.vinhnq.api.profile.domain.DayCount;
import com.vinhnq.api.profile.domain.LeaderboardMetric;
import com.vinhnq.api.profile.domain.LeaderboardPeriod;
import com.vinhnq.api.profile.domain.BoardEntry;
import com.vinhnq.api.profile.domain.BoardStanding;
import com.vinhnq.api.profile.domain.ProfileOwner;
import com.vinhnq.api.profile.domain.ProfileSettings;
import com.vinhnq.api.profile.domain.ProfileStats;
import com.vinhnq.api.profile.domain.StoredStats;
import java.sql.Date;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Repository;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class ProfileRepository {

	private final ProfileJpaRepository jpa;

	private final JsonMapper json;

	public ProfileSettings settings(long userId) {
		Object[] row = jpa.settings(userId).getFirst();
		return new ProfileSettings((String) row[0], Boolean.TRUE.equals(row[1]), Boolean.TRUE.equals(row[2]));
	}

	public boolean usernameTakenByOther(String username, long userId) {
		return jpa.usernameTakenByOther(username, userId);
	}

	public void updateSettings(long userId, String username, boolean isPublic, boolean hidden) {
		jpa.updateSettings(userId, username, isPublic, hidden);
	}

	public Optional<ProfileOwner> publicOwner(String username) {
		return jpa.publicOwner(username)
			.stream()
			.findFirst()
			.map(r -> new ProfileOwner(((Number) r[0]).longValue(), (String) r[1], (String) r[2], (String) r[3],
					instant(r[4])));
	}

	public List<Long> staleUserIds(long after, Instant since, int limit) {
		return jpa.staleUserIds(after, since, limit);
	}

	public Optional<StoredStats> stats(long userId) {
		return jpa.stats(userId).stream().findFirst().map(r -> {
			List<String> posts = json.readValue((String) r[8], new TypeReference<List<String>>() {
			});
			List<DayCount> activity = json.readValue((String) r[9], new TypeReference<List<DayCount>>() {
			});
			ProfileStats stats = new ProfileStats(num(r[2]), num(r[3]), num(r[4]), num(r[5]), num(r[6]), num(r[7]),
					posts, activity, localDate(r[10]));
			return new StoredStats(stats, ((Number) r[0]).longValue(), instant(r[1]));
		});
	}

	public void saveStats(long userId, long progressVersion, ProfileStats s) {
		jpa.upsertStats(userId, progressVersion, s.streak(), s.longestStreak(), s.activeDaysWeek(),
				s.questionsLearned(), s.questionsWeek(), s.vocabLearned(), json.writeValueAsString(s.postsRead()),
				json.writeValueAsString(s.activity()), s.lastActiveDay());
	}

	public void deleteStatsOfDisabled() {
		jpa.deleteStatsOfDisabled();
	}

	/** Replaces every board in the caller's transaction: readers keep seeing the old snapshot until commit. */
	public int rebuildLeaderboard(Instant at, Instant weekSince, int maxPerBoard) {
		jpa.clearLeaderboard();
		int rows = 0;
		for (LeaderboardPeriod period : LeaderboardPeriod.values()) {
			for (LeaderboardMetric metric : LeaderboardMetric.values()) {
				rows += jpa.insertBoard(period.name(), metric.name(), period.name() + "_" + metric.name(), at,
						weekSince, maxPerBoard);
			}
		}
		return rows;
	}

	public void hideAndDismiss(long userId) {
		jpa.hideAndDismiss(userId);
		jpa.removeFromLeaderboard(userId);
	}

	public void dismissNotice(long userId) {
		jpa.dismissNotice(userId);
	}

	public boolean notStaff(long userId) {
		return jpa.notStaff(userId);
	}

	public boolean noticeDismissed(long userId) {
		return jpa.noticeDismissed(userId);
	}

	public void removeFromLeaderboard(long userId) {
		jpa.removeFromLeaderboard(userId);
	}

	public List<BoardEntry> board(LeaderboardPeriod period, LeaderboardMetric metric, int after, int limit) {
		List<BoardEntry> rows = new ArrayList<>();
		for (Object[] r : jpa.board(period.name(), metric.name(), after, limit)) {
			rows.add(new BoardEntry(num(r[0]), num(r[1]), ((Number) r[2]).longValue(), (String) r[3], (String) r[4],
					(String) r[5], Boolean.TRUE.equals(r[6]), num(r[7])));
		}
		return rows;
	}

	public List<BoardStanding> standingsOf(long userId) {
		List<BoardStanding> rows = new ArrayList<>();
		for (Object[] r : jpa.entriesOf(userId)) {
			rows.add(new BoardStanding(LeaderboardPeriod.valueOf((String) r[0]), LeaderboardMetric.valueOf((String) r[1]),
					num(r[2]), num(r[3]), num(r[4])));
		}
		return rows;
	}

	public Optional<Instant> leaderboardComputedAt() {
		return jpa.lastComputedAt().stream().filter(v -> v != null).findFirst().map(ProfileRepository::instant);
	}

	private static int num(Object value) {
		return ((Number) value).intValue();
	}

	private static LocalDate localDate(Object value) {
		return switch (value) {
			case null -> null;
			case LocalDate d -> d;
			case Date d -> d.toLocalDate();
			default -> LocalDate.parse(value.toString());
		};
	}

	private static Instant instant(Object value) {
		return switch (value) {
			case Instant i -> i;
			case OffsetDateTime o -> o.toInstant();
			case Timestamp t -> t.toInstant();
			default -> throw new IllegalStateException("Unexpected timestamp " + value);
		};
	}

}
