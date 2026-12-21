package com.vinhnq.api.pro.domain;

import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;

/**
 * Who reads Max-only interview questions (content access {@code max}, owner decision 21/12/2026: Pro and Pro Max felt
 * the same, so the hardest hands-on questions moved to Max). Max members and staff always do. Fairness rule: a member
 * who PAID for Pro before {@link #PAID_PRO_CUTOFF} bought "every in-depth question", so while that paid Pro period is
 * active they keep reading Max-only questions too. Gifted, granted, invited, referral or contribution Pro does not.
 */
public final class MaxQuestions {

	/**
	 * 22/12/2026 00:00 Vietnam time: paid Pro entitlements created strictly before this keep reading Max-only questions
	 * while active. Do not move it later: members who pay for Pro from now on buy Pro without the Max-only questions.
	 */
	public static final Instant PAID_PRO_CUTOFF = LocalDateTime.of(2026, 12, 22, 0, 0)
		.atZone(ZoneId.of("Asia/Ho_Chi_Minh"))
		.toInstant();

	private MaxQuestions() {
	}

	/** A paid Pro period bought before the cutoff that is running now. */
	public static boolean grandfathered(List<Entitlement> live, Instant now) {
		return live.stream()
			.anyMatch(e -> e.isActive(now) && e.plan() == PlanTier.PRO && e.source() == EntitlementSource.PAYMENT
					&& e.createdAt() != null && e.createdAt().isBefore(PAID_PRO_CUTOFF));
	}

}
