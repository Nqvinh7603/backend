package com.vinhnq.api.pro.domain;

import java.time.Instant;

/**
 * The effective tier of one user right now. {@code bypass}: staff whose permissions see everything (reported as
 * PRO, never limited). {@code expiresAt} is the end of the current Pro period (null when unlimited or not Pro);
 * {@code source} the source of the entitlement that grants it (null when not Pro or bypass only).
 */
public record ProStatus(Tier tier, boolean bypass, Instant expiresAt, EntitlementSource source) {

	public static final ProStatus MEMBER = new ProStatus(Tier.MEMBER, false, null, null);

	public boolean isPro() {
		return tier == Tier.PRO;
	}

}
