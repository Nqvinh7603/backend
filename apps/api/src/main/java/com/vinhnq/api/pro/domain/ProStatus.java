package com.vinhnq.api.pro.domain;

import java.time.Instant;

/**
 * The effective tier of one user right now. {@code bypass}: staff whose permissions see everything (reported as
 * PRO, never limited). {@code expiresAt} is the end of the current paid period, Max then the Pro that continues it
 * (null when unlimited or not Pro); {@code source} the source of the entitlement that grants it (null when not Pro or
 * bypass only). {@code tier} stays PRO for Max holders (Max includes Pro): {@code max} says Max is active, until
 * {@code maxUntil} (null for staff bypass). {@code maxQuestions}: reads Max-only interview questions (Max, staff, or a
 * paid Pro bought before {@link MaxQuestions#PAID_PRO_CUTOFF}).
 */
public record ProStatus(Tier tier, boolean bypass, Instant expiresAt, EntitlementSource source, boolean max,
		Instant maxUntil, boolean maxQuestions) {

	public static final ProStatus MEMBER = new ProStatus(Tier.MEMBER, false, null, null);

	public ProStatus(Tier tier, boolean bypass, Instant expiresAt, EntitlementSource source) {
		this(tier, bypass, expiresAt, source, false, null, false);
	}

	public boolean isPro() {
		return tier == Tier.PRO;
	}

}
