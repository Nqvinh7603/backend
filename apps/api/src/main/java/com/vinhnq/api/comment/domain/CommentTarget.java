package com.vinhnq.api.comment.domain;

import com.vinhnq.api.shared.domain.InvalidInputException;
import java.util.Locale;
import java.util.regex.Pattern;

/**
 * A thread key, written {@code post:<slug>} or {@code question:<id>} on the wire. The key is the post slug or the
 * question id ({@code kb-<slug>}), shared by both languages: one community thread per post or question.
 */
public record CommentTarget(TargetType type, String key) {

	private static final Pattern KEY = Pattern.compile("^[a-z0-9][a-z0-9/_-]{0,199}$");

	public CommentTarget {
		if (type == null || key == null || !KEY.matcher(key).matches()) {
			throw new InvalidInputException("Invalid comment target");
		}
		if (type == TargetType.QUESTION && !key.startsWith("kb-")) {
			throw new InvalidInputException("Invalid comment target");
		}
	}

	public static CommentTarget parse(String value) {
		if (value == null) {
			throw new InvalidInputException("target is required");
		}
		int colon = value.indexOf(':');
		if (colon <= 0) {
			throw new InvalidInputException("target must look like post:<slug> or question:<id>");
		}
		String type = value.substring(0, colon).toUpperCase(Locale.ROOT);
		TargetType parsed = switch (type) {
			case "POST" -> TargetType.POST;
			case "QUESTION" -> TargetType.QUESTION;
			default -> throw new InvalidInputException("target must look like post:<slug> or question:<id>");
		};
		return new CommentTarget(parsed, value.substring(colon + 1));
	}

	public String wire() {
		return type.name().toLowerCase(Locale.ROOT) + ":" + key;
	}

}
