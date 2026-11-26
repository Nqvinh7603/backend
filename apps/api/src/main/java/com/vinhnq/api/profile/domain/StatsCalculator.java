package com.vinhnq.api.profile.domain;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.TreeSet;

/**
 * Pure stats over a progress snapshot. Day keys are in the learner's own time zone, which the server does not
 * know, so "today" is the date at UTC+14 (the earliest zone) and a streak still counts when its last active day is
 * up to two days before that: the same streak the learner sees in the app, wherever they live.
 */
public final class StatsCalculator {

	public static final int ACTIVITY_DAYS = 14;

	public static final int MAX_POSTS = 500;

	private static final long WEEK_MS = 7L * 24 * 60 * 60 * 1000;

	private StatsCalculator() {
	}

	public static LocalDate today(Instant now) {
		return LocalDate.ofInstant(now, ZoneOffset.ofHours(14));
	}

	public static ProfileStats compute(ProgressSnapshot snapshot, Instant now) {
		LocalDate today = today(now);
		TreeSet<LocalDate> active = new TreeSet<>();
		for (Map.Entry<String, Integer> day : snapshot.activityByDay().entrySet()) {
			if (day.getValue() != null && day.getValue() > 0) {
				parse(day.getKey()).filter(d -> !d.isAfter(today)).ifPresent(active::add);
			}
		}
		int streak = 0;
		for (int start = 0; start <= 2 && streak == 0; start++) {
			LocalDate cursor = today.minusDays(start);
			while (active.contains(cursor)) {
				streak++;
				cursor = cursor.minusDays(1);
			}
		}
		int longest = 0;
		int run = 0;
		LocalDate previous = null;
		for (LocalDate day : active) {
			run = previous != null && previous.plusDays(1).equals(day) ? run + 1 : 1;
			longest = Math.max(longest, run);
			previous = day;
		}
		// The learner's "today" is somewhere in [today - 2, today]: anchor the week and the activity strip on their
		// last active day when it is that recent, so a learner west of UTC+14 does not see an empty "tomorrow".
		LocalDate anchor = !active.isEmpty() && !active.last().isBefore(today.minusDays(2)) ? active.last() : today;
		int activeWeek = (int) active.stream().filter(d -> d.isAfter(anchor.minusDays(7))).count();
		long weekAgo = now.toEpochMilli() - WEEK_MS;
		int questionsWeek = (int) snapshot.questionCards().values().stream().filter(at -> at != null && at >= weekAgo)
			.count();
		List<DayCount> activity = new ArrayList<>(ACTIVITY_DAYS);
		for (int offset = ACTIVITY_DAYS - 1; offset >= 0; offset--) {
			String key = anchor.minusDays(offset).toString();
			Integer count = snapshot.activityByDay().get(key);
			activity.add(new DayCount(key, count == null ? 0 : Math.max(0, count)));
		}
		List<String> posts = snapshot.postsRead().stream().sorted().limit(MAX_POSTS).toList();
		return new ProfileStats(streak, Math.max(longest, streak), activeWeek, snapshot.questionCards().size(),
				questionsWeek, snapshot.vocabCards(), posts, activity, active.isEmpty() ? null : active.last());
	}

	private static java.util.Optional<LocalDate> parse(String key) {
		try {
			return java.util.Optional.of(LocalDate.parse(key));
		}
		catch (DateTimeParseException ex) {
			return java.util.Optional.empty();
		}
	}

}
