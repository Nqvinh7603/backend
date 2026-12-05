package com.vinhnq.api.content.domain;

import com.vinhnq.api.shared.domain.InvalidInputException;
import java.util.Arrays;

/**
 * Who reads the full text of an interview question or a post: {@code FREE} everyone (questions: every member),
 * {@code PRO} Pro members, or a member spending one of today's Pro trial uses (others get the preview / teaser),
 * {@code PRO_ONLY} Pro members only, the trial never unlocks it. Missing everywhere: questions {@code PRO}, posts
 * {@code FREE} (see {@link ContentRules#effectiveAccess}).
 */
public enum Access {

	FREE("free"), PRO("pro"), PRO_ONLY("pro_only");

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
			.orElseThrow(() -> new InvalidInputException("Unknown access " + key + " (free, pro or pro_only)"));
	}

}
