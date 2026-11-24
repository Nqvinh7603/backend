package com.vinhnq.api.contribution.domain;

import java.time.Instant;
import java.util.UUID;

public record PublicQuestion(UUID id, String title, String body, String answer, String level, String authorName,
		Instant acceptedAt) {
}
