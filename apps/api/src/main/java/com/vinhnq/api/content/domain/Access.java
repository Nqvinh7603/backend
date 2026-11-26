package com.vinhnq.api.content.domain;

import com.vinhnq.api.shared.domain.InvalidInputException;
import java.util.Arrays;

/**
 * Who reads the full answer of an interview question: {@code FREE} every member, {@code PRO} Pro members only
 * (others get the preview). Questions without a value anywhere are {@code PRO}; posts have no access level.
 */
public enum Access {

	FREE("free"), PRO("pro");

	public static final Access DEFAULT = PRO;

	private final String key;

	Access(String key) {
		this.key = key;
	}

	public String key() {
		return key;
	}

	public static Access fromKey(String key) {
		return Arrays.stream(values())
			.filter(a -> a.key.equals(key))
			.findFirst()
			.orElseThrow(() -> new InvalidInputException("Unknown access " + key + " (free or pro)"));
	}

}
