package com.vinhnq.api.pro.domain;

/**
 * Tier of a paid plan, an order or an entitlement row. MAX ("Pro Max · Thực chiến") includes everything PRO gives and
 * runs on top of it. Buying Max with paid Pro left (since 12/12/2026): that Pro's remaining value comes off the Max
 * price and the Pro is used up ({@link MaxCredit}); unpaid Pro (gifted, granted, bonus) is frozen while Max is active
 * and resumes after it (see {@link AccessTimeline}).
 */
public enum PlanTier {

	PRO, MAX;

	public static PlanTier of(String value) {
		return value == null ? PRO : valueOf(value);
	}

}
