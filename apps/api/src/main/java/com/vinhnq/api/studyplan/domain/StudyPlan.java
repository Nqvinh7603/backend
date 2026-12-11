package com.vinhnq.api.studyplan.domain;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

/**
 * A member's interview prep plan: day 1 is {@code startDate}, the last day the eve of {@code interviewDate}.
 * {@code weakTopics}: the level-test topics studied first when it was generated.
 */
public record StudyPlan(long id, long userId, LocalDate interviewDate, LocalDate startDate, TargetLevel level,
		List<String> focusTopics, List<String> weakTopics, Instant updatedAt, List<Item> items) {

	public StudyPlan {
		focusTopics = List.copyOf(focusTopics);
		weakTopics = List.copyOf(weakTopics);
		items = List.copyOf(items);
	}

	public int days() {
		return (int) (interviewDate.toEpochDay() - startDate.toEpochDay());
	}

	/** Day number of {@code today} in this plan: 0 before day 1, {@code days() + 1} from the interview day on. */
	public int dayOf(LocalDate today) {
		long day = today.toEpochDay() - startDate.toEpochDay() + 1;
		return (int) Math.clamp(day, 0, days() + 1L);
	}

	public enum Kind {

		QUESTION("question"), NOTEBOOK("notebook");

		private final String key;

		Kind(String key) {
			this.key = key;
		}

		public String key() {
			return key;
		}

		public static Kind fromKey(String key) {
			return "notebook".equals(key) ? NOTEBOOK : QUESTION;
		}

	}

	/**
	 * One thing to do on a day: a question ({@code ref} = slug) or a notebook page ({@code ref} = notebook/page).
	 * {@code id} is 0 before it is stored.
	 */
	public record Item(long id, int day, int position, Kind kind, String topic, String ref, Instant doneAt) {

		public String key() {
			return kind.key() + ":" + ref;
		}

	}

}
