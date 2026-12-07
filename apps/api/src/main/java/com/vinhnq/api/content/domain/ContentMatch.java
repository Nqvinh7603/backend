package com.vinhnq.api.content.domain;

/** A catalog item whose title is close to a given text ({@code score} is pg_trgm similarity, 0..1). */
public record ContentMatch(ContentType type, String slug, String title, double score) {
}
