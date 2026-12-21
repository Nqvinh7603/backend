package com.vinhnq.api.studyplan.domain;

import java.time.LocalDate;
import java.util.List;

/**
 * A plan as its owner sees it now: {@code today} is the day number (0 before day 1, {@code days + 1} from the
 * interview day on); {@code total} / {@code done} count the items shown. Locked items stay in the plan so the member
 * sees what Pro (questions) or a notebook purchase (pages) would open.
 */
public record PlanView(LocalDate interviewDate, LocalDate startDate, int days, int today, String level,
		List<String> focusTopics, List<String> weakTopics, boolean pro, int total, int done, List<Day> plan) {

	public record Day(int day, LocalDate date, List<Entry> items) {
	}

	/**
	 * One item. Questions: {@code slug}, titles, {@code level}, {@code access} (free | pro | pro_only | max), {@code locked}
	 * when the member cannot read it (Pro, or for max the Max-only reader). Notebook pages: {@code notebook} and {@code page} ids, {@code locked} when not owned.
	 */
	public record Entry(long id, String kind, String topic, String slug, String notebook, String page, String titleVi,
			String titleEn, String level, String access, boolean locked, boolean done) {
	}

}
