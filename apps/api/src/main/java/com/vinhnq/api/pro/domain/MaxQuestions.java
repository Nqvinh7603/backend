package com.vinhnq.api.pro.domain;

import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;

/**
 * Who reads Max-only interview questions (content access {@code max}, owner decision 21/12/2026: Pro and Pro Max felt
 * the same, so the hardest hands-on questions moved to Max). Max members and staff always do. Early buyers do too
 * (owner decision 22/12/2026): a member with a confirmed paid order that included Pro (the combo too), placed before
 * {@link #EARLY_BUYER_CUTOFF} and whose grant no admin revoked, keeps these questions whenever they have any active Pro:
 * after renewing, after buying lifetime Pro, while gifted Pro runs. Gifted, granted, invited, referral or contribution
 * Pro alone never makes an early buyer. The query is {@code EntitlementRepository#hasProOrderedBefore}.
 */
public final class MaxQuestions {

	/**
	 * 22/12/2026 00:00 Vietnam time; an order placed at this instant or later is not early. Do not move it later:
	 * members who order Pro from now on buy Pro without the Max-only questions.
	 */
	public static final Instant EARLY_BUYER_CUTOFF = LocalDateTime.of(2026, 12, 22, 0, 0)
		.atZone(ZoneId.of("Asia/Ho_Chi_Minh"))
		.toInstant();

	/**
	 * How the revoke reason of a Pro grant starts when a lifetime purchase replaced it. This is what tells it from an
	 * admin's revocation, in rows already stored too: do not change the text.
	 */
	public static final String REPLACED_BY_LIFETIME = "replaced by lifetime Pro";

	private MaxQuestions() {
	}

}
