package com.vinhnq.api.contribution.domain;

import java.time.Instant;
import java.util.UUID;

/** {@code locale} is vi|en, {@code level} junior|mid|senior (QUESTION only, optional). */
public record Contribution(UUID id, long authorId, ContributionType type, String postSlug, String locale,
		String title, String body, String level, String answer, ContributionStatus status, Long reviewerId,
		String reviewNote, Instant createdAt, Instant reviewedAt) {
}
