package com.vinhnq.api.studyplan;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.vinhnq.api.studyplan.domain.StudyPlan.Item;
import com.vinhnq.api.studyplan.domain.StudyPlan.Kind;
import com.vinhnq.api.studyplan.domain.StudyPlanRules;
import com.vinhnq.api.studyplan.domain.StudyPlanRules.Candidate;
import com.vinhnq.api.studyplan.domain.TargetLevel;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

class StudyPlanRulesTest {

	private static final List<String> TOPICS = List.of("java-core", "jvm", "concurrency", "spring-boot");

	/** Ten questions per topic: 3 junior, 4 mid, 3 senior, in learning order. */
	private static List<Candidate> pool() {
		List<Candidate> pool = new ArrayList<>();
		for (String topic : TOPICS) {
			for (int i = 0; i < 10; i++) {
				pool.add(new Candidate(topic + "-" + i, topic, i < 3 ? "junior" : i < 7 ? "mid" : "senior"));
			}
		}
		return pool;
	}

	private static List<Item> questions(List<Item> items) {
		return items.stream().filter(i -> i.kind() == Kind.QUESTION).toList();
	}

	@Test
	void givenOneDayAndAWeakTopic_whenLaidOut_thenSixQuestionsWeakTopicFirstEasyFirst() {
		List<Item> items = StudyPlanRules.layOut(1, TargetLevel.MIDDLE, TOPICS, List.of("concurrency"), pool(),
				Map.of());

		assertThat(questions(items)).hasSize(StudyPlanRules.QUESTIONS_PER_DAY);
		assertThat(items.getFirst().ref()).isEqualTo("concurrency-0");
		assertThat(items.get(1).ref()).isEqualTo("concurrency-1");
		assertThat(items).allMatch(i -> i.day() == 1);
	}

	@Test
	void givenMoreDays_whenLaidOut_thenTheBudgetGrowsUntilThePoolRunsOutFrontLoaded() {
		int few = questions(StudyPlanRules.layOut(3, TargetLevel.MIDDLE, TOPICS, List.of(), pool(), Map.of())).size();
		List<Item> many = StudyPlanRules.layOut(30, TargetLevel.MIDDLE, TOPICS, List.of(), pool(), Map.of());

		assertThat(few).isEqualTo(3 * StudyPlanRules.QUESTIONS_PER_DAY);
		assertThat(questions(many)).hasSize(40).extracting(Item::ref).doesNotHaveDuplicates();
		// 40 questions over 30 days: two a day from day 1, the last ten days free for review.
		assertThat(many.stream().map(Item::day).distinct()).hasSize(20);
		assertThat(many.stream().filter(i -> i.day() == 1)).hasSize(2);
	}

	@Test
	void givenAJuniorTarget_whenLaidOut_thenNoSeniorQuestions() {
		List<Item> items = StudyPlanRules.layOut(30, TargetLevel.JUNIOR, TOPICS, List.of(), pool(), Map.of());

		assertThat(items).extracting(Item::ref).noneMatch(ref -> ref.endsWith("-7") || ref.endsWith("-9"));
		assertThat(items).hasSize(28);
	}

	@Test
	void givenNotebookPages_whenLaidOut_thenEachDayStartsWithAPageNeverRepeated() {
		Map<String, String> pages = Map.of("jvm", "java-core/jvm-memory", "concurrency", "java-concurrency/threads");
		List<Item> items = StudyPlanRules.layOut(10, TargetLevel.MIDDLE, TOPICS, List.of(), pool(), pages);

		List<Item> notebook = items.stream().filter(i -> i.kind() == Kind.NOTEBOOK).toList();
		assertThat(notebook).extracting(Item::ref).containsExactlyInAnyOrder("java-core/jvm-memory",
				"java-concurrency/threads");
		assertThat(notebook).allMatch(i -> i.position() == 0);
	}

	@Test
	void givenDaysOutOfRange_whenLaidOut_thenRejected() {
		assertThatThrownBy(() -> StudyPlanRules.layOut(0, TargetLevel.MIDDLE, TOPICS, List.of(), pool(), Map.of()))
			.isInstanceOf(IllegalArgumentException.class);
		assertThatThrownBy(() -> StudyPlanRules.layOut(31, TargetLevel.MIDDLE, TOPICS, List.of(), pool(), Map.of()))
			.isInstanceOf(IllegalArgumentException.class);
	}

	@Test
	void givenAChosenList_whenLaidOut_thenItsOrderIsKeptRepeatsDroppedAndDaysAreEven() {
		List<Candidate> chosen = new ArrayList<>(pool().subList(0, 13));
		Collections.reverse(chosen);
		chosen.add(chosen.getFirst());

		List<Item> items = StudyPlanRules.layOutChosen(3, chosen);

		assertThat(items).extracting(Item::ref)
			.containsExactlyElementsOf(chosen.subList(0, 13).stream().map(Candidate::slug).toList());
		// 13 questions over 3 days: 5, 5 and 3, like the web page shows them.
		assertThat(items).extracting(Item::day).containsExactly(1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 3, 3, 3);
		assertThat(items).allMatch(i -> i.kind() == Kind.QUESTION);
	}

	@Test
	void givenDaysOutOfRange_whenAChosenListIsLaidOut_thenRejected() {
		assertThatThrownBy(() -> StudyPlanRules.layOutChosen(0, pool())).isInstanceOf(IllegalArgumentException.class);
		assertThatThrownBy(() -> StudyPlanRules.layOutChosen(StudyPlanRules.MAX_DAYS + 1, pool()))
			.isInstanceOf(IllegalArgumentException.class);
	}

}
