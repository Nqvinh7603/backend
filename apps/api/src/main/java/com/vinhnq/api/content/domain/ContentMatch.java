package com.vinhnq.api.content.domain;

/**
 * A catalog item whose title is close to a given text ({@code score} is pg_trgm similarity, 0..1); {@code group} is
 * the topic of a question (roadmap stage of a post).
 */
public record ContentMatch(ContentType type, String slug, String group, String title, double score) {
}
