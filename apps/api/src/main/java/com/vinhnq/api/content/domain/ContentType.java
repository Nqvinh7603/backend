package com.vinhnq.api.content.domain;

import com.vinhnq.api.shared.domain.InvalidInputException;
import java.util.Arrays;

/** What a status applies to: a post ({@code src/content/posts}) or an interview question ({@code src/content/interview}). */
public enum ContentType {

	POST("post"), QUESTION("question");

	private final String key;

	ContentType(String key) {
		this.key = key;
	}

	public String key() {
		return key;
	}

	public static ContentType fromKey(String key) {
		return Arrays.stream(values())
			.filter(t -> t.key.equals(key))
			.findFirst()
			.orElseThrow(() -> new InvalidInputException("Unknown content type " + key));
	}

}
