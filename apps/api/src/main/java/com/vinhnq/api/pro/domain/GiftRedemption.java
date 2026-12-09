package com.vinhnq.api.pro.domain;

import java.time.Instant;

/**
 * A member's redemption of a gift code. RESERVED holds a slot until {@code holdUntil}; UNLOCKED gave Pro through
 * {@code proUntil} (null when the member already had Pro with no end); EXPIRED gave its slot back.
 */
public record GiftRedemption(long id, long codeId, String code, String campaign, int days, int unlockAfterCards,
		long userId, Status status, Instant redeemedAt, Instant holdUntil,
		Instant unlockedAt, Instant proUntil, Instant expiredAt, PlanTier tier) {

	public enum Status {

		RESERVED, UNLOCKED, EXPIRED

	}

}
