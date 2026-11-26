package com.vinhnq.api.content.domain;

import com.vinhnq.api.shared.domain.InvalidInputException;
import java.util.Arrays;

/**
 * How an item is shown. {@code HIDDEN}: 404 for everyone except {@code content.manage}; {@code MEMBERS}: behind the
 * sign-in gate like the interview section. A scheduled item (publish time in the future) is hidden until then.
 */
public enum Visibility {

	PUBLISHED("published"), HIDDEN("hidden"), MEMBERS("members");

	private final String key;

	Visibility(String key) {
		this.key = key;
	}

	public String key() {
		return key;
	}

	public static Visibility fromKey(String key) {
		return Arrays.stream(values())
			.filter(v -> v.key.equals(key))
			.findFirst()
			.orElseThrow(() -> new InvalidInputException("Unknown status " + key));
	}

}
