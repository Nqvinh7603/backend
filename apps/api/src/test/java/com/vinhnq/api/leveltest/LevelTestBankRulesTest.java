package com.vinhnq.api.leveltest;

import static org.assertj.core.api.Assertions.assertThat;

import com.vinhnq.api.leveltest.domain.LevelTestBank;
import com.vinhnq.api.leveltest.domain.LevelTestBank.Bucket;
import com.vinhnq.api.leveltest.domain.LevelTestBank.Row;
import com.vinhnq.api.leveltest.domain.LevelTestBank.Stats;
import com.vinhnq.api.leveltest.domain.LevelTestBank.Toggle;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;

/** Pure rules of the question bank: discrimination, labels at their thresholds, default order, plan slots. */
class LevelTestBankRulesTest {

	@Test
	void givenTopAndBottomQuarters_whenDiscrimination_thenTopShareMinusBottomShareTwoDecimals() {
		// top 4/5 right, bottom 1/4 right → 0.8 - 0.25 = 0.55
		assertThat(LevelTestBank.discrimination(stats(20, 10, 5, 4, 4, 1))).isEqualTo(0.55);
		// strong members get it wrong more often than weak ones → negative
		assertThat(LevelTestBank.discrimination(stats(20, 10, 3, 0, 3, 3))).isEqualTo(-1.0);
	}

	@Test
	void givenFewerThanThreeAnswersInAQuarter_whenDiscrimination_thenUnknown() {
		assertThat(LevelTestBank.discrimination(stats(20, 10, 2, 2, 5, 0))).isNull();
		assertThat(LevelTestBank.discrimination(stats(20, 10, 5, 5, 2, 0))).isNull();
	}

	@Test
	void givenShareRightAtTheThresholds_whenLabelled_thenStrictlyAbove90TooEasyStrictlyBelow20TooHard() {
		assertThat(LevelTestBank.flag(stats(9, 9, 0, 0, 0, 0))).isEqualTo(LevelTestBank.NO_DATA);
		assertThat(LevelTestBank.flag(stats(10, 9, 0, 0, 0, 0))).isEqualTo(LevelTestBank.OK); // exactly 90%
		assertThat(LevelTestBank.flag(stats(20, 19, 0, 0, 0, 0))).isEqualTo(LevelTestBank.TOO_EASY); // 95%
		assertThat(LevelTestBank.flag(stats(10, 2, 0, 0, 0, 0))).isEqualTo(LevelTestBank.OK); // exactly 20%
		assertThat(LevelTestBank.flag(stats(20, 3, 0, 0, 0, 0))).isEqualTo(LevelTestBank.TOO_HARD); // 15%
	}

	@Test
	void givenMiddlingShareRight_whenDiscriminationBelowPointOne_thenNoDiscriminationElseOk() {
		assertThat(LevelTestBank.flag(stats(20, 10, 4, 2, 4, 2))).isEqualTo(LevelTestBank.NO_DISCRIMINATION); // 0.0
		assertThat(LevelTestBank.flag(stats(20, 10, 10, 6, 10, 5))).isEqualTo(LevelTestBank.OK); // exactly 0.1
		assertThat(LevelTestBank.flag(stats(20, 10, 2, 2, 2, 0))).isEqualTo(LevelTestBank.OK); // unknown → ok
	}

	@Test
	void givenMixedRows_whenSortedByDefault_thenEnabledProblemsWorstFirstThenOkThenNoDataDisabledLast() {
		List<Row> rows = new ArrayList<>(List.of(row("ok", stats(20, 10, 4, 4, 4, 0), true),
				row("hard-15", stats(20, 3, 0, 0, 0, 0), true), row("hard-5", stats(20, 1, 0, 0, 0, 0), true),
				row("flat", stats(20, 10, 4, 2, 4, 2), true), row("easy", stats(20, 19, 0, 0, 0, 0), true),
				row("new", Stats.none("new"), true), row("off-hard", stats(20, 1, 0, 0, 0, 0), false)));
		rows.sort(LevelTestBank.PROBLEM_FIRST);

		assertThat(rows).extracting(Row::slug)
			.containsExactly("hard-5", "hard-15", "flat", "easy", "ok", "new", "off-hard");
	}

	@Test
	void givenRowsPerSlot_whenBuckets_thenShortWhenNoEnabledLowBelowThreeOkOtherwise() {
		List<Row> rows = new ArrayList<>();
		rows.add(row("j1", "jvm", "junior", false));
		rows.add(row("m1", "jvm", "mid", true));
		for (int i = 0; i < 3; i++) {
			rows.add(row("s" + i, "jvm", "senior", true));
		}
		List<Bucket> buckets = LevelTestBank.buckets(rows);

		assertThat(buckets).hasSize(20);
		assertThat(bucket(buckets, "jvm", "junior")).isEqualTo(new Bucket("jvm", "junior", 1, 1, 0, "short"));
		assertThat(bucket(buckets, "jvm", "mid")).isEqualTo(new Bucket("jvm", "mid", 1, 1, 1, "low"));
		assertThat(bucket(buckets, "jvm", "senior")).isEqualTo(new Bucket("jvm", "senior", 1, 3, 3, "ok"));
		// Redis / Kafka has no senior slot in the plan.
		assertThat(buckets).noneMatch(b -> b.area().equals("messaging") && b.level().equals("senior"));
	}

	private static Bucket bucket(List<Bucket> buckets, String area, String level) {
		return buckets.stream().filter(b -> b.area().equals(area) && b.level().equals(level)).findFirst().orElseThrow();
	}

	private static Stats stats(long asked, long correct, long topAsked, long topCorrect, long bottomAsked,
			long bottomCorrect) {
		return new Stats("s", asked, correct, 0, 0, null, topAsked, topCorrect, bottomAsked, bottomCorrect, null);
	}

	private static Row row(String slug, Stats stats, boolean enabled) {
		return LevelTestBank.row(slug, "jvm", "mid", "t", "t", true, stats,
				enabled ? null : new Toggle(false, null, null, null, null, null));
	}

	private static Row row(String slug, String topic, String level, boolean enabled) {
		return LevelTestBank.row(slug, topic, level, "t", "t", true, Stats.none(slug),
				enabled ? null : new Toggle(false, null, null, null, null, null));
	}

}
