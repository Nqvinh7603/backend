package com.vinhnq.api.aiinterview.domain;

import java.time.Instant;

/** A stored "Hỏi Otto" exchange as admins see it for quality review: no account detail at all. */
public record OttoSample(long id, String lang, String tier, String question, String answer, String sources,
		String outcome, Instant createdAt) {
}
