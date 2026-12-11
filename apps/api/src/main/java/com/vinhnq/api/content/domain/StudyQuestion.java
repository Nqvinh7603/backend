package com.vinhnq.api.content.domain;

/**
 * An interview question the prep plan may show: slug, topic ({@code group_key}), titles, level (junior | mid | senior,
 * may be null), learning order inside its topic (may be null) and effective access.
 */
public record StudyQuestion(String slug, String topic, String titleVi, String titleEn, String level, Integer order,
		Access access) {
}
