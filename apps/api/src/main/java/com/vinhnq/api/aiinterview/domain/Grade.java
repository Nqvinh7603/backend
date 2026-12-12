package com.vinhnq.api.aiinterview.domain;

import java.util.List;

/**
 * Claude's grading of one answer, normalised: {@code score} 0-10, {@code passed} (đạt / chưa đạt), the reference points
 * the answer covered and missed, factual mistakes, a better 3-5 sentence answer, and one follow-up question an
 * interviewer would ask (empty when grading a follow-up answer).
 */
public record Grade(int score, boolean passed, List<String> covered, List<String> missing, List<String> mistakes,
		String betterAnswer, String followUp) {

	public static final int MAX_ITEMS = 6;

	public static final int MAX_ITEM_CHARS = 400;

	public static final int MAX_BETTER_CHARS = 2000;

	public static final int MAX_FOLLOW_UP_CHARS = 400;

	public Grade {
		score = Math.clamp(score, 0, 10);
		covered = trim(covered);
		missing = trim(missing);
		mistakes = trim(mistakes);
		betterAnswer = cut(betterAnswer, MAX_BETTER_CHARS);
		followUp = cut(followUp, MAX_FOLLOW_UP_CHARS);
	}

	private static List<String> trim(List<String> items) {
		if (items == null) {
			return List.of();
		}
		return items.stream()
			.filter(s -> s != null && !s.isBlank())
			.map(s -> cut(s, MAX_ITEM_CHARS))
			.limit(MAX_ITEMS)
			.toList();
	}

	private static String cut(String s, int max) {
		if (s == null) {
			return "";
		}
		String t = s.strip();
		return t.length() <= max ? t : t.substring(0, max - 1) + "…";
	}

}
