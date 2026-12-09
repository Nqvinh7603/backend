package com.vinhnq.api.reviewpr.domain;

import java.util.Locale;
import java.util.Optional;

/**
 * What a review comment says is wrong with a line: the tags the learner picks from. {@link #NIT} is a non-blocking
 * style remark: it is never the answer to a planted issue (those are real problems) and never counts as a false alarm.
 */
public enum ReviewCategory {

	BUG, SECURITY, PERFORMANCE, DESIGN, NIT;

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
