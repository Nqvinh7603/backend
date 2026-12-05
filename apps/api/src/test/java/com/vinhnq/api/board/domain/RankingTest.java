package com.vinhnq.api.board.domain;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class RankingTest {

	@Test
	void givenEmptyParentOrEnds_thenOneStepAwayFromTheNeighbour() {
		assertThat(Ranking.between(null, null)).isEqualTo(Ranking.STEP);
		assertThat(Ranking.between(null, 2048.0)).isEqualTo(1024.0);
		assertThat(Ranking.between(2048.0, null)).isEqualTo(3072.0);
	}

	@Test
	void givenTwoNeighbours_thenTheMidpoint_untilTheGapIsTooSmall() {
		assertThat(Ranking.between(1024.0, 2048.0)).isEqualTo(1536.0);
		assertThat(Ranking.between(1.0, 1.0 + Ranking.MIN_GAP / 2)).isNaN();
		double low = 1024;
		double high = 2048;
		int halvings = 0;
		while (!Double.isNaN(Ranking.between(low, high))) {
			high = Ranking.between(low, high);
			halvings++;
		}
		assertThat(halvings).isBetween(25, 40);
	}

}
