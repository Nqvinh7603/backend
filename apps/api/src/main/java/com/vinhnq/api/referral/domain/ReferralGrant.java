package com.vinhnq.api.referral.domain;

/**
 * What paying a referral grants right now, computed exactly as the automatic settlement does.
 * @param referredDays Pro days for the friend (always {@link ReferralRules#REWARD_DAYS})
 * @param referrerDays Pro days for the referrer after eligibility and caps (0..{@link ReferralRules#REWARD_DAYS})
 * @param limit why the referrer gets less than {@link ReferralRules#REWARD_DAYS}: monthly_cap, lifetime_cap,
 * referrer_not_eligible or referrer_inactive; null when they get the full reward
 */
public record ReferralGrant(int referredDays, int referrerDays, String limit) {

	public static final String MONTHLY_CAP = "monthly_cap";

	public static final String LIFETIME_CAP = "lifetime_cap";

	/** A cap (not eligibility) cuts the referrer's days: an admin must confirm with overrideCaps. */
	public boolean capped() {
		return MONTHLY_CAP.equals(limit) || LIFETIME_CAP.equals(limit);
	}

}
