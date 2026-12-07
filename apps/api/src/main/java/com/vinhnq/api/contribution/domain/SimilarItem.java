package com.vinhnq.api.contribution.domain;

/**
 * A duplicate hint for the reviewer: an existing question / post ({@code kind} question | post, {@code ref} its slug)
 * or another contribution ({@code kind} contribution, {@code ref} its id) whose title is close (pg_trgm, 0..1).
 * {@code topic} is the question's topic (for its link), null otherwise.
 */
public record SimilarItem(String kind, String ref, String topic, String title, double score) {
}
