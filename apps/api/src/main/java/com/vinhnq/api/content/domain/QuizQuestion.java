package com.vinhnq.api.content.domain;

/**
 * An interview question the level test may ask: slug, topic ({@code group_key}), titles, level (junior | mid |
 * senior), effective access and the position (0-3) of the right option of its quiz. Never sent to a browser as is.
 */
public record QuizQuestion(String slug, String topic, String titleVi, String titleEn, String level, Access access,
		int answer) {
}
