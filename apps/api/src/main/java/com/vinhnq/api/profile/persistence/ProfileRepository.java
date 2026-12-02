package com.vinhnq.api.profile.persistence;

import com.vinhnq.api.profile.domain.DayCount;
import com.vinhnq.api.profile.domain.LeaderboardMetric;
import com.vinhnq.api.profile.domain.LeaderboardPeriod;
import com.vinhnq.api.profile.domain.LeaderboardRow;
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
		return new ProfileSettings((String) row[0], Boolean.TRUE.equals(row[1]));
	}

	public boolean usernameTakenByOther(String username, long userId) {
		return jpa.usernameTakenByOther(username, userId);
	}

	public void updateSettings(long userId, String username, boolean isPublic) {
		jpa.updateSettings(userId, username, isPublic);
	}

	public Optional<ProfileOwner> publicOwner(String username) {
		return jpa.publicOwner(username)
			.stream()
			.findFirst()
			.map(r -> new ProfileOwner(((Number) r[0]).longValue(), (String) r[1], (String) r[2], (String) r[3],
					instant(r[4])));
	}

	public List<Long> publicUserIds(long after, int limit) {
		return jpa.publicUserIds(after, limit);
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

	public void deleteStatsOfPrivate() {
		jpa.deleteStatsOfPrivate();
	}

	/** Replaces every board in the caller's transaction: readers keep seeing the old snapshot until commit. */
	public int rebuildLeaderboard(Instant at, int maxPerBoard) {
		jpa.clearLeaderboard();
		int rows = 0;
		for (LeaderboardPeriod period : LeaderboardPeriod.values()) {
			for (LeaderboardMetric metric : LeaderboardMetric.values()) {
				rows += jpa.insertBoard(period.name(), metric.name(), period.name() + "_" + metric.name(), at,
						maxPerBoard);
			}
		}
		return rows;
	}

	public void removeFromLeaderboard(long userId) {
		jpa.removeFromLeaderboard(userId);
	}

	public List<LeaderboardRow> board(LeaderboardPeriod period, LeaderboardMetric metric, int after, int limit) {
		List<LeaderboardRow> rows = new ArrayList<>();
		for (Object[] r : jpa.board(period.name(), metric.name(), after, limit)) {
			rows.add(new LeaderboardRow(num(r[0]), num(r[1]), (String) r[2], (String) r[3], (String) r[4], num(r[5])));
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
