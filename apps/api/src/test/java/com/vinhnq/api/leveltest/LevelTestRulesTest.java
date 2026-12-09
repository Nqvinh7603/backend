package com.vinhnq.api.leveltest;

import static org.assertj.core.api.Assertions.assertThat;

import com.vinhnq.api.leveltest.domain.LevelTest.Candidate;
import com.vinhnq.api.leveltest.domain.LevelTest.Drawn;
import com.vinhnq.api.leveltest.domain.LevelTest.Grade;
import com.vinhnq.api.leveltest.domain.LevelTest.Item;
import com.vinhnq.api.leveltest.domain.LevelTestArea;
import com.vinhnq.api.leveltest.domain.LevelTestRules;
import com.vinhnq.api.leveltest.domain.TestLevel;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.stream.Collectors;
import org.junit.jupiter.api.Test;

/** Pure rules: stratified draw, weighted score, level thresholds. */
class LevelTestRulesTest {

	@Test
	void givenFullPool_whenDrawn_thenFifteenDistinctFiveEachLevelEasyFirstAndEveryArea() {
		List<Drawn> drawn = LevelTestRules.draw(fullPool(), new Random(7));

		assertThat(drawn).hasSize(15);
		assertThat(drawn.stream().map(Drawn::slug).distinct()).hasSize(15);
		assertThat(drawn.stream().collect(Collectors.groupingBy(Drawn::level, Collectors.counting())))
			.isEqualTo(Map.of("junior", 5L, "mid", 5L, "senior", 5L));
		List<String> levels = drawn.stream().map(Drawn::level).toList();
		assertThat(levels.subList(0, 5)).containsOnly("junior");
		assertThat(levels.subList(10, 15)).containsOnly("senior");
		Map<LevelTestArea, Long> perArea = drawn.stream().collect(Collectors.groupingBy(Drawn::area, Collectors.counting()));
		assertThat(perArea).containsEntry(LevelTestArea.JAVA, 3L).hasSize(7);
		assertThat(perArea.values()).allMatch(n -> n >= 2);
	}

	@Test
	void givenSmallOrOffTopicPool_whenDrawn_thenWhatFitsAndNeverOutsideTheAreas() {
		List<Candidate> pool = List.of(new Candidate("a", "jvm", "senior", 0, true),
				new Candidate("b", "jvm", "senior", 1, false), new Candidate("c", "devops", "junior", 2, true));

		List<Drawn> drawn = LevelTestRules.draw(pool, new Random(1));

		assertThat(drawn).extracting(Drawn::slug).containsExactlyInAnyOrder("a", "b");
		assertThat(LevelTestRules.draw(List.of(), new Random(1))).isEmpty();
	}

	@Test
	void givenScores_whenLevelRead_thenThresholdsAt45And75() {
		assertThat(LevelTestRules.levelOf(100)).isEqualTo(TestLevel.SENIOR);
		assertThat(LevelTestRules.levelOf(75)).isEqualTo(TestLevel.SENIOR);
		assertThat(LevelTestRules.levelOf(74)).isEqualTo(TestLevel.MIDDLE);
		assertThat(LevelTestRules.levelOf(45)).isEqualTo(TestLevel.MIDDLE);
		assertThat(LevelTestRules.levelOf(44)).isEqualTo(TestLevel.JUNIOR);
		assertThat(LevelTestRules.levelOf(0)).isEqualTo(TestLevel.JUNIOR);
	}

	@Test
	void givenAnswers_whenGraded_thenSeniorWeighsThreeAndSkippedIsWrong() {
		List<Drawn> drawn = LevelTestRules.draw(fullPool(), new Random(3));

		// All junior and mid right, no senior: 15 of 30 = 50% → Middle.
		Grade middle = LevelTestRules.grade(answer(drawn, d -> !d.level().equals("senior"), 0));
		assertThat(middle.score()).isEqualTo(50);
		assertThat(middle.level()).isEqualTo(TestLevel.MIDDLE);
		assertThat(middle.correct()).isEqualTo(10);

		// Plus three senior: 24 of 30 = 80% → Senior; plus two only: 21 of 30 = 70% → Middle.
		assertThat(LevelTestRules.grade(answer(drawn, d -> !d.level().equals("senior"), 3)).level())
			.isEqualTo(TestLevel.SENIOR);
		assertThat(LevelTestRules.grade(answer(drawn, d -> !d.level().equals("senior"), 2)).score()).isEqualTo(70);

		// Only junior right: 5 of 30 = 17% → Junior, and the weakest area is one with nothing right.
		Grade junior = LevelTestRules.grade(answer(drawn, d -> d.level().equals("junior"), 0));
		assertThat(junior.score()).isEqualTo(17);
		assertThat(junior.level()).isEqualTo(TestLevel.JUNIOR);
		assertThat(junior.weakest()).isPresent();
		assertThat(junior.weakest().get().percent()).isZero();

		// Everything right: 100%, no weak area.
		Grade all = LevelTestRules.grade(answer(drawn, d -> true, 0));
		assertThat(all.score()).isEqualTo(100);
		assertThat(all.weakest()).isEmpty();
	}

	/** Items with {@code right} answered correctly, plus the first {@code extraSenior} senior ones. */
	private static List<Item> answer(List<Drawn> drawn, java.util.function.Predicate<Drawn> right, int extraSenior) {
		List<Item> items = new ArrayList<>();
		int seniors = 0;
		for (int i = 0; i < drawn.size(); i++) {
			Drawn d = drawn.get(i);
			boolean ok = right.test(d);
			if (!ok && d.level().equals("senior") && seniors < extraSenior) {
				seniors++;
				ok = true;
			}
			items.add(new Item(i, d.slug(), d.topic(), d.area(), d.level(), d.answer(), ok ? d.answer() : null, ok));
		}
		return items;
	}

	static List<Candidate> fullPool() {
		List<Candidate> pool = new ArrayList<>();
		for (LevelTestArea area : LevelTestArea.values()) {
			for (String level : List.of("junior", "mid", "senior")) {
				for (int i = 0; i < 3; i++) {
					pool.add(new Candidate(area.key() + "-" + level + "-" + i, area.topics().getFirst(), level, i % 4, i == 0));
				}
			}
		}
		return pool;
	}

}
