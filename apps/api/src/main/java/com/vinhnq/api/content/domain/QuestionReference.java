package com.vinhnq.api.content.domain;

import com.vinhnq.api.shared.domain.InvalidInputException;

/**
 * SteelReed's own answer to one interview question in one language, as the web app pushed it: the key card ("Thẻ
 * chốt"), the "3 ý phải nói" and the body, Markdown with diagrams stripped. Read server side only (AI grading).
 * {@code hash}: the web's hash of {@code body}, so a push only sends what changed.
 */
public record QuestionReference(String slug, String lang, String hash, String body) {

	public static final int MAX_BODY = 12_000;

	public QuestionReference {
		if (slug == null || !slug.matches("[a-z0-9][a-z0-9-]{0,199}")) {
			throw new InvalidInputException("Bad reference slug");
		}
		if (!"vi".equals(lang) && !"en".equals(lang)) {
			throw new InvalidInputException("Reference lang is vi or en");
		}
		if (hash == null || hash.isBlank() || hash.length() > 64) {
			throw new InvalidInputException("Reference hash is required (at most 64 characters)");
		}
		if (body == null || body.isBlank() || body.length() > MAX_BODY) {
			throw new InvalidInputException("Reference body is required (at most " + MAX_BODY + " characters)");
		}
	}

}
