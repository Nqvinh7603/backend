package com.vinhnq.api.referral.domain;

import java.util.List;

/** Admin overview: rewards and referrer days this calendar month, accounts still pending, top referrers this month. */
public record ReferralOverview(long rewardedThisMonth, long referrerDaysThisMonth, long pending,
		List<TopReferrer> topReferrers) {

	public record TopReferrer(long userId, String name, String email, long rewarded) {
	}

}
