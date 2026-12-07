package com.vinhnq.api.reviewpr.domain;

import java.util.Locale;
import java.util.Optional;

/** What a review comment says is wrong with a line: the four tags the learner picks from. */
public enum ReviewCategory {

	BUG, SECURITY, PERFORMANCE, DESIGN;

	public static Optional<ReviewCategory> fromKey(String key) {
		if (key == null) {
			return Optional.empty();
		}
		try {
			return Optional.of(valueOf(key.strip().toUpperCase(Locale.ROOT)));
		}
		catch (IllegalArgumentException e) {
			return Optional.empty();
		}
	}

}
