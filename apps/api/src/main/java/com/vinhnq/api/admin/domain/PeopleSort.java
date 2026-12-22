package com.vinhnq.api.admin.domain;

import java.util.Locale;
import java.util.Optional;

/** Column order of the admin people table. */
public enum PeopleSort {

	JOINED_DESC, JOINED_ASC, ACTIVE_DESC, ACTIVE_ASC, LEARNED_DESC, LEARNED_ASC;

	/** Empty when {@code value} names no sort. */
	public static Optional<PeopleSort> parse(String value) {
		try {
			return Optional.of(valueOf(value.strip().toUpperCase(Locale.ROOT)));
		}
		catch (IllegalArgumentException unknown) {
			return Optional.empty();
		}
	}

}
