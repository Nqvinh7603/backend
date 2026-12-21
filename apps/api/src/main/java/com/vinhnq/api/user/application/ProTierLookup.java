package com.vinhnq.api.user.application;

import com.vinhnq.api.rbac.domain.Permission;
import java.time.Instant;
import java.util.Set;

/** Port implemented by the pro feature (keeps user free of a dependency on pro): the effective tier of a user. */
public interface ProTierLookup {

	ProTier lookup(long userId, Set<Permission> permissions);

	/**
	 * @param tier MEMBER or PRO
	 * @param bypass staff who see everything (tier is PRO)
	 * @param expiresAt end of the current Pro period, null when unlimited or not Pro
	 * @param source MANUAL, INVITE, PAYMENT or REFERRAL; null when not Pro through an entitlement
	 * @param max Pro Max is active (lifetime included; always true for staff bypass)
	 * @param maxQuestions reads Max-only interview questions (Max, staff, or paid Pro bought before the cutoff)
	 */
	record ProTier(String tier, boolean bypass, Instant expiresAt, String source, boolean max, boolean maxQuestions) {
	}

}
