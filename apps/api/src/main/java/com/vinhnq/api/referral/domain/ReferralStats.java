package com.vinhnq.api.referral.domain;

/**
 * A referrer's numbers: friends rewarded (joined and verified) and still pending, Pro days earned in total and this
 * calendar month, rewards this month.
 */
public record ReferralStats(long joined, long pending, long daysEarned, long daysThisMonth, long rewardsThisMonth) {

	public int monthDaysLeft() {
		return (int) Math.max(0, ReferralRules.MONTH_DAY_CAP - daysThisMonth);
	}

	public int monthRewardsLeft() {
		return (int) Math.max(0, ReferralRules.MONTH_REWARD_CAP - rewardsThisMonth);
	}

}
