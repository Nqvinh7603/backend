package com.vinhnq.api.pro.domain;

import java.time.Instant;
import java.util.Set;

/**
 * A member's redemption of a gift code. RESERVED holds a slot until {@code holdUntil}; UNLOCKED gave Pro through
 * {@code proUntil} (null when the member already had Pro with no end); EXPIRED gave its slot back.
 * {@code baselineCards}: interview-question cards the member had at redemption, which never count.
 */
public record GiftRedemption(long id, long codeId, String code, String campaign, int days, int unlockAfterCards,
		long userId, Status status, Instant redeemedAt, Instant holdUntil, Set<String> baselineCards,
		Instant unlockedAt, Instant proUntil, Instant expiredAt) {

	public enum Status {

		RESERVED, UNLOCKED, EXPIRED

	}

}
