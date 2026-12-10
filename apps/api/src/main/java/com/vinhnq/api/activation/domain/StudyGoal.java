package com.vinhnq.api.activation.domain;

import com.vinhnq.api.shared.domain.InvalidInputException;
import java.util.Locale;

/** What the new member studies for, asked with the level in the onboarding flow (step 1). */
public enum StudyGoal {

	/** "Phỏng vấn trong 2 tuần tới". */
	TWO_WEEKS,
	/** "Phỏng vấn trong 1–2 tháng". */
	ONE_TWO_MONTHS,
	/** "Chỉ học thêm". */
	LEARNING;

	public String key() {
		return name().toLowerCase(Locale.ROOT);
	}

	/** {@code two_weeks | one_two_months | learning} (any case); null or blank = not answered. */
	public static StudyGoal parse(String raw) {
		if (raw == null || raw.isBlank()) {
			return null;
		}
		for (StudyGoal goal : values()) {
			if (goal.key().equalsIgnoreCase(raw.strip())) {
				return goal;
			}
		}
		throw new InvalidInputException("goal must be two_weeks, one_two_months or learning");
	}

	public static StudyGoal ofKey(String key) {
		return key == null ? null : parse(key);
	}

}
