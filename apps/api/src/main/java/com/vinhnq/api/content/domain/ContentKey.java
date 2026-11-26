package com.vinhnq.api.content.domain;

import com.vinhnq.api.shared.domain.InvalidInputException;
import java.util.regex.Pattern;

/** One post or question; both languages share the slug. */
public record ContentKey(ContentType type, String slug) {

	private static final Pattern SLUG = Pattern.compile("[a-z0-9][a-z0-9-]{0,199}");

	public ContentKey {
		if (type == null || slug == null || !SLUG.matcher(slug).matches()) {
			throw new InvalidInputException("Invalid content key " + type + ":" + slug);
		}
	}

	/** {@code post:my-slug}, as written to the audit log. */
	public String target() {
		return type.key() + ":" + slug;
	}

}
