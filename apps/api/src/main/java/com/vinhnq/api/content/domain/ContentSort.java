package com.vinhnq.api.content.domain;

import com.vinhnq.api.shared.domain.InvalidInputException;
import java.util.Arrays;

/** Keyset orders of the admin table; each has its own index on {@code content_item}. */
public enum ContentSort {

	NEWEST("newest"), OLDEST("oldest"), TITLE("title");

	private final String key;

	ContentSort(String key) {
		this.key = key;
	}

	public String key() {
		return key;
	}

	public static ContentSort fromKey(String key) {
		if (key == null || key.isBlank()) {
			return NEWEST;
		}
		return Arrays.stream(values())
			.filter(s -> s.key.equals(key))
			.findFirst()
			.orElseThrow(() -> new InvalidInputException("Unknown sort " + key));
	}

}
