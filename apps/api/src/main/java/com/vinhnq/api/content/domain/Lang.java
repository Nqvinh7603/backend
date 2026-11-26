package com.vinhnq.api.content.domain;

import com.vinhnq.api.shared.domain.InvalidInputException;
import java.util.Set;

/** Override scope: {@code *} is both languages, {@code vi} / {@code en} override it field by field. */
public final class Lang {

	public static final String BOTH = "*";

	private static final Set<String> VALID = Set.of(BOTH, "vi", "en");

	private Lang() {
	}

	public static String require(String lang) {
		String value = lang == null || lang.isBlank() ? BOTH : lang;
		if (!VALID.contains(value)) {
			throw new InvalidInputException("lang must be *, vi or en");
		}
		return value;
	}

}
