package com.vinhnq.api.studyplan.domain;

import com.vinhnq.api.shared.domain.InvalidInputException;
import java.util.Arrays;
import java.util.List;
import java.util.Optional;

/**
 * The level a member interviews for, and the question levels the plan draws from (easy first): a Junior plan skips
 * Senior questions, a Senior plan skips Junior basics.
 */
public enum TargetLevel {

	JUNIOR("junior", List.of("junior", "mid")),
	MIDDLE("middle", List.of("junior", "mid", "senior")),
	SENIOR("senior", List.of("mid", "senior"));

	private final String key;

	private final List<String> questionLevels;

	TargetLevel(String key, List<String> questionLevels) {
		this.key = key;
		this.questionLevels = questionLevels;
	}

	public String key() {
		return key;
	}

	/** Question levels in this plan; a question without a level counts as {@code mid}. */
	public boolean includes(String questionLevel) {
		return questionLevels.contains(questionLevel == null ? "mid" : questionLevel);
	}

	public static Optional<TargetLevel> fromKey(String key) {
		return Arrays.stream(values()).filter(l -> l.key.equals(key)).findFirst();
	}

	public static TargetLevel parse(String key) {
		return fromKey(key).orElseThrow(() -> new InvalidInputException("level must be junior, middle or senior"));
	}

}
