package com.vinhnq.api.contribution.domain;

/**
 * A duplicate hint for the reviewer: an existing question / post ({@code kind} question | post, {@code ref} its slug)
 * or another contribution ({@code kind} contribution, {@code ref} its id) whose title is close (pg_trgm, 0..1).
 */
public record SimilarItem(String kind, String ref, String title, double score) {
}
