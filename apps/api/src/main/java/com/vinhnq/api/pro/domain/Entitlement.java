package com.vinhnq.api.pro.domain;

import java.time.Instant;

/**
 * One access period (a row of the entitlement ledger). {@code plan}: PRO or MAX. {@code expiresAt} null = no end.
 * Active = not revoked, started, not yet expired.
 */
public record Entitlement(long id, long userId, EntitlementSource source, Instant startsAt, Instant expiresAt,
		Long grantedBy, String note, Long orderId, Instant createdAt, Instant revokedAt, PlanTier plan) {

	public boolean isActive(Instant now) {
		return revokedAt == null && !startsAt.isAfter(now) && (expiresAt == null || expiresAt.isAfter(now));
	}

	public boolean isMax() {
		return plan == PlanTier.MAX;
	}

}
