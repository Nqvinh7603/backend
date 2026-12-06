package com.vinhnq.api.referral.domain;

import java.time.Instant;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;

/**
 * Counts {@link Learning} in a window from the parts of a synced Store document that matter: the last answer time of
 * each interview-question card ({@code kb-*}, epoch ms) and the day logs ({@code YYYY-MM-DD}, the learner's local date,
 * value = cards + topics + code + interviews that day). The window starts at the beginning of the Vietnam day of
 * {@code from}. Active days are the Vietnam dates of the answers in the window plus the day logs with activity whose
 * date falls in it.
 */
public final class LearningCounter {

	private LearningCounter() {
	}

	public static Learning between(Map<String, Long> questionAts, Map<String, Integer> dayActivity, Instant from,
			Instant to) {
		LocalDate firstDay = LocalDate.ofInstant(from, ReferralRules.ZONE);
		LocalDate lastDay = LocalDate.ofInstant(to, ReferralRules.ZONE);
		long fromMs = firstDay.atStartOfDay(ReferralRules.ZONE).toInstant().toEpochMilli();
		long toMs = to.toEpochMilli();
		int questions = 0;
		Set<LocalDate> days = new HashSet<>();
		for (Long at : questionAts.values()) {
			if (at != null && at >= fromMs && at <= toMs) {
				questions++;
				days.add(LocalDate.ofInstant(Instant.ofEpochMilli(at), ReferralRules.ZONE));
			}
		}
		for (Map.Entry<String, Integer> day : dayActivity.entrySet()) {
			if (day.getValue() == null || day.getValue() <= 0) {
				continue;
			}
			LocalDate date = parse(day.getKey());
			if (date != null && !date.isBefore(firstDay) && !date.isAfter(lastDay)) {
				days.add(date);
			}
		}
		return new Learning(questions, days.size());
	}

	private static LocalDate parse(String key) {
		try {
			return LocalDate.parse(key);
		}
		catch (DateTimeParseException ex) {
			return null;
		}
	}

}
