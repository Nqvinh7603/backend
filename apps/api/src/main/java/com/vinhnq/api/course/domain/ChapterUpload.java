package com.vinhnq.api.course.domain;

import com.vinhnq.api.shared.domain.InvalidInputException;
import java.util.Map;

/**
 * A chapter as an admin uploads it. Checked by hand, with messages that never quote the text: a validation error is
 * logged and returned as is, and paid text must not end up there.
 */
public record ChapterUpload(int number, String title, String summary, String duration, boolean free,
		boolean published, String body, Map<String, String> diagrams) {

	static final int BODY_MAX = 200_000;

	static final int DIAGRAMS_MAX = 20;

	public ChapterUpload {
		title = clean(title);
		summary = clean(summary);
		duration = clean(duration);
		body = body == null ? "" : body.strip();
		diagrams = diagrams == null ? Map.of() : Map.copyOf(diagrams);
		if (number < 1 || number > 99) {
			throw new InvalidInputException("number must be between 1 and 99");
		}
		if (title.isEmpty() || title.length() > 160) {
			throw new InvalidInputException("title must be 1-160 characters");
		}
		if (summary.length() > 400) {
			throw new InvalidInputException("summary must be at most 400 characters");
		}
		if (duration.length() > 40) {
			throw new InvalidInputException("duration must be at most 40 characters");
		}
		if (free && number != 1) {
			throw new InvalidInputException("Only chapter 1 can be free");
		}
		if (body.isEmpty() || body.length() > BODY_MAX) {
			throw new InvalidInputException("body must be 1-" + BODY_MAX + " characters");
		}
		if (body.indexOf('\0') >= 0) {
			throw new InvalidInputException("body has a NUL character");
		}
		if (diagrams.size() > DIAGRAMS_MAX) {
			throw new InvalidInputException("At most " + DIAGRAMS_MAX + " diagrams per chapter");
		}
		diagrams.forEach(DiagramSvg::check);
	}

	private static String clean(String value) {
		return value == null ? "" : value.strip();
	}

	@Override
	public String toString() {
		return "ChapterUpload[" + number + ", " + body.length() + " chars]";
	}

}
