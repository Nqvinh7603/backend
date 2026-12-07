package com.vinhnq.api.contribution.domain;

import java.time.Instant;
import java.util.UUID;

/**
 * {@code locale} is vi|en, {@code level} junior|mid|senior (QUESTION / POST only, optional). Contributor-program
 * fields ({@code topic … rewardedAt}) are null for the older under-post feedback and suggestions; a program item is
 * one with a {@code termsVersion}. {@code creditName} null means anonymous.
 */
public record Contribution(UUID id, long authorId, ContributionType type, String postSlug, String locale,
		String title, String body, String level, String answer, ContributionStatus status, Long reviewerId,
		String reviewNote, Instant createdAt, Instant reviewedAt, String topic, String context, String creditName,
		String termsVersion, Instant termsAcceptedAt, String contentSlug, Instant rewardedAt) {

	/** Submitted through the contributor program (terms accepted): accepting it earns the Pro reward. */
	public boolean isProgram() {
		return termsVersion != null;
	}

}
