package com.vinhnq.api.pro.domain;

import java.time.Instant;

/** One Pro grant. {@code expiresAt} null = no end. Active = not revoked, started, not yet expired. */
public record Entitlement(long id, long userId, EntitlementSource source, Instant startsAt, Instant expiresAt,
		Long grantedBy, String note, Long orderId, Instant createdAt, Instant revokedAt) {

	public boolean isActive(Instant now) {
		return revokedAt == null && !startsAt.isAfter(now) && (expiresAt == null || expiresAt.isAfter(now));
	}

}
