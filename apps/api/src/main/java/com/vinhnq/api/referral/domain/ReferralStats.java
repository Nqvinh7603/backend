package com.vinhnq.api.referral.domain;

/**
 * A referrer's numbers: friends rewarded and still pending, Pro days earned in total, rewards this calendar month.
 */
public record ReferralStats(long joined, long pending, long daysEarned, long rewardsThisMonth) {

	/** Pro days the referrer can still earn from invites, ever. */
	public int daysLeft() {
		return (int) Math.max(0, ReferralRules.LIFETIME_DAY_CAP - daysEarned);
	}

	public int monthRewardsLeft() {
		return (int) Math.max(0, ReferralRules.MONTH_REWARD_CAP - rewardsThisMonth);
	}

}
