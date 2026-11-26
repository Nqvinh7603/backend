package com.vinhnq.api.profile.domain;

import java.util.Map;
import java.util.Set;

/**
 * What the stats need from a synced Store document (apps/web features/progress/schema.ts): activity per day key
 * ({@code YYYY-MM-DD}, the learner's local date), the last answer time of each interview-question card
 * ({@code kb-*}, 0 when unknown), the number of vocabulary cards ({@code vocab-*}) and the posts read.
 */
public record ProgressSnapshot(Map<String, Integer> activityByDay, Map<String, Long> questionCards, int vocabCards,
		Set<String> postsRead) {

	public static final ProgressSnapshot EMPTY = new ProgressSnapshot(Map.of(), Map.of(), 0, Set.of());

}
