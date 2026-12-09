package com.vinhnq.api.reviewpr.domain;

import java.util.Locale;
import java.util.Optional;

/** The reviewer's call when submitting, as on GitHub: approve the merge or ask for changes. */
public enum ReviewDecision {

	APPROVE, REQUEST_CHANGES;

	public static Optional<ReviewDecision> fromKey(String key) {
		if (key == null) {
			return Optional.empty();
		}
		try {
			return Optional.of(valueOf(key.strip().toUpperCase(Locale.ROOT).replace('-', '_')));
		}
		catch (IllegalArgumentException e) {
			return Optional.empty();
		}
	}

}
