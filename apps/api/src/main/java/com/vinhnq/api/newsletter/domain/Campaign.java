package com.vinhnq.api.newsletter.domain;

import java.time.Instant;

/**
 * One post announced to subscribers. Counts are live from the outbox until every row is final, then frozen on the
 * campaign row ({@code finishedAt}).
 */
public record Campaign(long id, String slug, String title, String postUrl, Long sentBy, String sentByEmail,
		Instant createdAt, int recipients, long pending, long sent, long failed, Instant finishedAt) {
}
