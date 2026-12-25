package com.vinhnq.api.aiinterview.domain;

import java.time.Instant;

/**
 * A stored "Hỏi Otto" exchange as admins see it for quality review: the member
 * ({@code userId}, {@code name}) only when the chat told them so and the admin may read users, else null. {@code remindable}: it swears, so an admin can mail its
 * author the rule (never naming them); {@code remindedAt}: already done.
 */
public record OttoSample(long id, String lang, String tier, String question, String answer, String sources,
		String outcome, Instant createdAt, Long userId, String name, boolean remindable, Instant remindedAt) {
}
