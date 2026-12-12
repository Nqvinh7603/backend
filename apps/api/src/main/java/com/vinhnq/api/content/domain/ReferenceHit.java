package com.vinhnq.api.content.domain;

/**
 * One interview question found by a keyword search over the reference answers: where it lives (topic + slug), its
 * title in the asked language, its effective access, how well it matched and the start of its reference answer.
 * {@code excerpt} is server-side only: the caller decides whether the reader may see it.
 */
public record ReferenceHit(String slug, String topic, String title, Access access, double score, String excerpt) {
}
