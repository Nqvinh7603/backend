package com.vinhnq.api.leveltest;

import static org.assertj.core.api.Assertions.assertThat;

import com.vinhnq.api.leveltest.domain.LevelTest.Candidate;
import com.vinhnq.api.leveltest.domain.LevelTest.Drawn;
import com.vinhnq.api.leveltest.domain.LevelTest.Item;
import com.vinhnq.api.leveltest.domain.LevelTest.Signals;
import com.vinhnq.api.leveltest.domain.LevelTest.Tier;
import com.vinhnq.api.leveltest.domain.LevelTestArea;
import com.vinhnq.api.leveltest.domain.LevelTestRules;
import com.vinhnq.api.leveltest.domain.TestLevel;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.Set;
import java.util.stream.Collectors;
import org.junit.jupiter.api.Test;

/** Pure rules: draw, timing, scores, thresholds, cheating flags, weeks. */
class LevelTestRulesTest {

	@Test
	void givenFullPool_whenDrawn_thenTwentyDistinct7Junior7Mid6SeniorEasyFirstEveryAreaShuffledOptions() {
		List<Drawn> drawn = LevelTestRules.draw(pool(), Set.of(), new Random(7));

		assertThat(drawn).hasSize(20);
		assertThat(drawn.stream().map(Drawn::slug).distinct()).hasSize(20);
		assertThat(drawn.stream().collect(Collectors.groupingBy(Drawn::level, Collectors.counting())))
			.isEqualTo(Map.of("junior", 7L, "mid", 7L, "senior", 6L));
		List<String> levels = drawn.stream().map(Drawn::level).toList();
		assertThat(levels.subList(0, 7)).containsOnly("junior");
		assertThat(levels.subList(14, 20)).containsOnly("senior");
		assertThat(drawn.stream().map(Drawn::area).distinct()).hasSize(7);
		assertThat(drawn).allSatisfy(d -> assertThat(d.options()).containsExactlyInAnyOrder(0, 1, 2, 3));
		assertThat(drawn.stream().map(Drawn::options).distinct().count()).isGreaterThan(1);
	}

	@Test
	void givenQuestionsSeenBefore_whenDrawn_thenUnseenOnesComeFirstAndRepeatsOnlyFillGaps() {
		List<Candidate> pool = pool();
		Set<String> seen = pool.stream().filter(c -> c.slug().endsWith("-0")).map(Candidate::slug).collect(Collectors.toSet());

		List<Drawn> drawn = LevelTestRules.draw(pool, seen, new Random(1));

		assertThat(drawn).hasSize(20).noneMatch(d -> seen.contains(d.slug()));
		// Only seen questions left: they are still used rather than a short test.
		assertThat(LevelTestRules.draw(pool, pool.stream().map(Candidate::slug).collect(Collectors.toSet()), new Random(1)))
			.hasSize(20);
	}

	@Test
	void givenAQuestionShown_whenAnswered_thenSixtySecondsPlusThreeGraceCount() {
		Instant shown = Instant.parse("2026-12-09T10:00:00Z");
		assertThat(LevelTestRules.inTime(shown, shown.plusSeconds(63))).isTrue();
		assertThat(LevelTestRules.inTime(shown, shown.plusSeconds(64))).isFalse();
		assertThat(LevelTestRules.deadline(shown)).isEqualTo(shown.plusSeconds(60));
	}

	@Test
	void givenScores_whenLevelRead_thenSeniorFrom75MiddleFrom45AndProBlends70To30() {
		assertThat(LevelTestRules.levelOf(75)).isEqualTo(TestLevel.SENIOR);
		assertThat(LevelTestRules.levelOf(74)).isEqualTo(TestLevel.MIDDLE);
		assertThat(LevelTestRules.levelOf(45)).isEqualTo(TestLevel.MIDDLE);
		assertThat(LevelTestRules.levelOf(44)).isEqualTo(TestLevel.JUNIOR);
		assertThat(LevelTestRules.combined(80, 50, Tier.PRO)).isEqualTo(71);
		assertThat(LevelTestRules.combined(80, null, Tier.PRO)).isEqualTo(80);
		assertThat(LevelTestRules.combined(80, 50, Tier.FREE)).isEqualTo(80);
		assertThat(LevelTestRules.codeDifficulty(TestLevel.MIDDLE)).isEqualTo("medium");
	}

	@Test
	void givenAnswers_whenGraded_thenSeniorWeighsThreeAndWrongOrSkippedIsZero() {
		List<Item> items = new ArrayList<>();
		items.add(item(0, "junior", true, 20_000));
		items.add(item(1, "mid", true, 20_000));
		items.add(item(2, "senior", false, 20_000));
		var grade = LevelTestRules.grade(items);
		assertThat(grade.correct()).isEqualTo(2);
		assertThat(grade.score()).isEqualTo(50);
		assertThat(grade.weakest()).isPresent();
	}

	@Test
	void givenSignals_whenChecked_thenEachHeuristicRaisesItsOwnFlag() {
		List<Item> calm = List.of(item(0, "junior", true, 20_000));
		assertThat(LevelTestRules.flags(calm, Signals.NONE, 0)).isEmpty();

		List<Item> fast = new ArrayList<>();
		for (int i = 0; i < 5; i++) {
			fast.add(item(i, "mid", true, 1_500));
		}
		assertThat(LevelTestRules.flags(fast, Signals.NONE, 0)).containsExactly("too_fast");
		assertThat(LevelTestRules.flags(calm, new Signals(3, 0, 0, 0), 0)).containsExactly("focus");
		assertThat(LevelTestRules.flags(calm, new Signals(2, 5, 9, 299), 0)).isEmpty();
		assertThat(LevelTestRules.flags(calm, new Signals(0, 0, 0, 300), 0)).containsExactly("large_insert");
		assertThat(LevelTestRules.flags(calm, Signals.NONE, 0.95)).containsExactly("similar");
	}

	@Test
	void givenTwoSources_whenCompared_thenCopiesScoreHighDespiteCommentsAndSpacing() {
		String a = "class Main { public static void main(String[] a) { int s = 0; for (int i = 0; i < 10; i++) s += i; System.out.println(s); } }";
		String b = "// mine\nclass Main {\n  public static void main(String[] a) {\n    int s = 0;\n    for (int i = 0; i < 10; i++) s += i;\n    System.out.println(s);\n  }\n}";
		String c = "import java.util.*; class Main { public static void main(String[] x) { var list = new ArrayList<Integer>(); list.add(1); } }";
		assertThat(LevelTestRules.similarity(a, b)).isGreaterThanOrEqualTo(0.9);
		assertThat(LevelTestRules.similarity(a, c)).isLessThan(0.5);
		assertThat(LevelTestRules.maxSimilarity(a, List.of(c, b))).isGreaterThanOrEqualTo(0.9);
	}

	@Test
	void givenVietnamSundayNightAndMondayMorning_whenWeekRead_thenWeeksSplitAtVietnamMidnight() {
		// Sun 2026-12-13 23:59 in Vietnam = 16:59Z; Monday starts at 17:00Z.
		assertThat(LevelTestRules.weekStart(Instant.parse("2026-12-13T16:59:00Z"))).isEqualTo(LocalDate.parse("2026-12-07"));
		assertThat(LevelTestRules.weekStart(Instant.parse("2026-12-13T17:00:00Z"))).isEqualTo(LocalDate.parse("2026-12-14"));
	}

	private static Item item(int position, String level, boolean correct, long millis) {
		Instant served = Instant.parse("2026-12-09T10:00:00Z").plusSeconds(position * 60L);
		return new Item(position, "q" + position, "java-core", LevelTestArea.JAVA, level, 0, List.of(0, 1, 2, 3), served,
				served.plusMillis(millis), correct ? 0 : 1, correct, false);
	}

	static List<Candidate> pool() {
		List<Candidate> pool = new ArrayList<>();
		for (LevelTestArea area : LevelTestArea.values()) {
			for (String level : List.of("junior", "mid", "senior")) {
				for (int i = 0; i < 3; i++) {
					pool.add(new Candidate(area.key() + "-" + level + "-" + i, area.topics().getFirst(), level, i % 4));
				}
			}
		}
		return pool;
	}

}
