package com.vinhnq.api.pro.domain;

/**
 * Tier of a paid plan, an order or an entitlement row. MAX ("Pro Max · Thực chiến") includes everything PRO gives and
 * runs on top of it: Pro of every kind (paid, combo, gifted, granted) is frozen while Max is active and resumes after
 * it with the same time left (see {@link AccessTimeline}).
 */
public enum PlanTier {

	PRO, MAX;

	public static PlanTier of(String value) {
		return value == null ? PRO : valueOf(value);
	}

}
