package com.vinhnq.api.activation.domain;

import com.vinhnq.api.shared.domain.InvalidInputException;
import java.util.Locale;

/** What a member prepares for, asked once on the welcome step ("Bạn đang ôn cho level nào?"). */
public enum StudyLevel {

	JUNIOR, MIDDLE, SENIOR;

	public String key() {
		return name().toLowerCase(Locale.ROOT);
	}

	/** {@code junior | middle | senior} (any case); null or blank = skipped. */
	public static StudyLevel parse(String raw) {
		if (raw == null || raw.isBlank()) {
			return null;
		}
		for (StudyLevel level : values()) {
			if (level.key().equalsIgnoreCase(raw.strip())) {
				return level;
			}
		}
		throw new InvalidInputException("level must be junior, middle or senior");
	}

	public static StudyLevel ofKey(String key) {
		return key == null ? null : parse(key);
	}

}
