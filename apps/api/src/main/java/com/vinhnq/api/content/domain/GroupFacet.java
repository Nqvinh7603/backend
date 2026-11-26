package com.vinhnq.api.content.domain;

/** A filter option of the admin table: a roadmap stage (posts) or a topic (questions), with its item count. */
public record GroupFacet(ContentType type, String key, String label, long count) {
}
