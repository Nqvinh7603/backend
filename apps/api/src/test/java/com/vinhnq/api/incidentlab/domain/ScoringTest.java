package com.vinhnq.api.incidentlab.domain;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Duration;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

class ScoringTest {

	@Test
	void givenAPerfectRun_whenScored_then100() {
		assertThat(Scoring.of(true, true, Duration.ofMinutes(12), 20, 0))
			.isEqualTo(new Scoring.Score(100, 30, 40, 20, 10));
	}

	@Test
	void givenAWrongRootCauseAndEveryHint_whenScored_thenOnlyFixAndTimeCount() {
		assertThat(Scoring.of(false, true, Duration.ofMinutes(5), 20, 3)).isEqualTo(new Scoring.Score(60, 0, 40, 20, 0));
	}

	@Test
	void givenNoFix_whenScored_thenOnlyTheRootCauseCounts() {
		assertThat(Scoring.of(true, false, Duration.ofMinutes(5), 20, 0)).isEqualTo(new Scoring.Score(30, 30, 0, 0, 0));
	}

	@ParameterizedTest(name = "{0} min of a 20 min lab → {1} time points")
	@CsvSource({ "0, 20", "20, 20", "30, 15", "40, 10", "50, 5", "60, 0", "300, 0" })
	void givenTheTimeToFix_whenScored_thenFullWithinTargetThenLinearToZeroAtThreeTimes(int minutes, int points) {
		assertThat(Scoring.timePoints(Duration.ofMinutes(minutes), 20)).isEqualTo(points);
	}

	@ParameterizedTest(name = "{0} hints → {1} hint points")
	@CsvSource({ "0, 10", "1, 7", "2, 4", "3, 0" })
	void givenHintsUsed_whenScored_thenEachCostsPoints(int hints, int points) {
		assertThat(Scoring.of(true, true, Duration.ZERO, 20, hints).hints()).isEqualTo(points);
	}

	@Test
	void givenAttempts_whenBrokenDown_thenResolvedOnesAreRecomputedAndOthersAreZero() {
		Instant start = Instant.parse("2026-12-09T10:00:00Z");
		Attempt resolved = new Attempt(UUID.randomUUID(), 1, "lab", Attempt.Status.RESOLVED, start, 1, "a", true,
				start.plus(Duration.ofMinutes(30)), 2, 92, start.plus(Duration.ofMinutes(31)));
		Attempt abandoned = new Attempt(UUID.randomUUID(), 1, "lab", Attempt.Status.ABANDONED, start, 0, null, null, null,
				0, 0, start.plus(Duration.ofMinutes(3)));

		assertThat(resolved.breakdown(20)).isEqualTo(new Scoring.Score(92, 30, 40, 15, 7));
		assertThat(abandoned.breakdown(20)).isEqualTo(Scoring.Score.ZERO);
	}

}
