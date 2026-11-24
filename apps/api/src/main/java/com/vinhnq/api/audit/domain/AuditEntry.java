package com.vinhnq.api.audit.domain;

import java.time.Instant;

/** One audit row; {@code detail} is raw JSON. {@code actorId} and {@code actorEmail} are null for system actions. */
public record AuditEntry(long id, Long actorId, String actorEmail, String action, String target, String detail,
		Instant at) {
}
