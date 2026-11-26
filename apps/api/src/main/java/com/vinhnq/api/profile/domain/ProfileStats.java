package com.vinhnq.api.profile.domain;

import java.time.LocalDate;
import java.util.List;

/**
 * Stats of a learner. {@code activeDaysWeek} and {@code questionsWeek} drive the weekly board, {@code longestStreak}
 * and {@code questionsLearned} the all-time one.
 */
public record ProfileStats(int streak, int longestStreak, int activeDaysWeek, int questionsLearned, int questionsWeek,
		int vocabLearned, List<String> postsRead, List<DayCount> activity, LocalDate lastActiveDay) {
}
