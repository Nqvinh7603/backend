package com.vinhnq.api.content.domain;

/**
 * An interview question as the catalog knows it: slug, topic ({@code group_key}), titles and level (junior | mid |
 * senior, null before the web pushed it).
 */
public record FreeQuestion(String slug, String topic, String titleVi, String titleEn, String level) {
}
