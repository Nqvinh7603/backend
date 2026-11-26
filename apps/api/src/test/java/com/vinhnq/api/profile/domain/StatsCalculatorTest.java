package com.vinhnq.api.profile.domain;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.Map;
import java.util.Set;
import org.junit.jupiter.api.Test;

class StatsCalculatorTest {

	private static final Instant NOW = Instant.parse("2026-11-26T14:00:00Z");

	/** 2026-11-27 at UTC+14. */
	private static final LocalDate TODAY = StatsCalculator.today(NOW);

	private static ProgressSnapshot activeOn(LocalDate... days) {
		Map<String, Integer> byDay = new HashMap<>();
		for (LocalDate day : days) {
			byDay.put(day.toString(), 3);
		}
		return new ProgressSnapshot(byDay, Map.of(), 0, Set.of());
	}

	@Test
	void givenLearnerWestOfUtc14_whenLastActiveYesterday_thenStreakStillCounts() {
		ProfileStats stats = StatsCalculator.compute(
				activeOn(TODAY.minusDays(1), TODAY.minusDays(2), TODAY.minusDays(3)), NOW);

		assertThat(stats.streak()).isEqualTo(3);
		assertThat(stats.activity().getLast().day()).isEqualTo(TODAY.minusDays(1).toString());
		assertThat(stats.activity().getLast().count()).isEqualTo(3);
	}

	@Test
	void givenGapOfThreeDays_whenComputing_thenStreakIsZeroButLongestKept() {
		ProfileStats stats = StatsCalculator.compute(
				activeOn(TODAY.minusDays(3), TODAY.minusDays(4), TODAY.minusDays(5), TODAY.minusDays(10)), NOW);

		assertThat(stats.streak()).isZero();
		assertThat(stats.longestStreak()).isEqualTo(3);
		assertThat(stats.activity()).hasSize(14);
	}

	@Test
	void givenQuestionCards_whenComputing_thenWeeklyCountsOnlyRecentAnswers() {
		long recent = NOW.toEpochMilli() - 86_400_000L;
		long old = NOW.toEpochMilli() - 30L * 86_400_000L;
		ProgressSnapshot snapshot = new ProgressSnapshot(Map.of(), Map.of("kb-a", recent, "kb-b", old, "kb-c", 0L), 4,
				Set.of("post-b", "post-a"));

		ProfileStats stats = StatsCalculator.compute(snapshot, NOW);

		assertThat(stats.questionsLearned()).isEqualTo(3);
		assertThat(stats.questionsWeek()).isEqualTo(1);
		assertThat(stats.vocabLearned()).isEqualTo(4);
		assertThat(stats.postsRead()).containsExactly("post-a", "post-b");
		assertThat(stats.lastActiveDay()).isNull();
	}

	@Test
	void givenUsernames_whenValidating_thenReservedAndBadShapesRejected() {
		assertThat(Username.validate("  Vinh_N ")).isEqualTo("vinh_n");
		for (String bad : new String[] { "ab", "-ab", "a--b", "admin", "administrator1", "leaderboard", "đức" }) {
			org.assertj.core.api.Assertions.assertThatThrownBy(() -> Username.validate(bad))
				.isInstanceOf(ProfileException.class);
		}
	}

}
