package com.vinhnq.api.course.domain;

import java.util.Arrays;
import java.util.Locale;
import java.util.Optional;

/** A chapter's zip, without its bytes. */
public record CourseFile(int chapter, Kind kind, String name, int size, String sha256) {

	/** The code a chapter starts from, and the author's version at its end. */
	public enum Kind {

		STARTER, SOLUTION;

		public String key() {
			return name().toLowerCase(Locale.ROOT);
		}

		public static Optional<Kind> of(String key) {
			return Arrays.stream(values()).filter(k -> k.key().equals(key)).findFirst();
		}

	}

}
