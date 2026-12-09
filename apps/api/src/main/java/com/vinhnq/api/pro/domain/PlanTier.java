package com.vinhnq.api.pro.domain;

/**
 * Tier of a paid plan, an order or an entitlement row. MAX ("Pro Max · Thực chiến") includes everything PRO gives and
 * runs on top of it: while Max is active, the member's remaining Pro time is frozen (see {@link AccessTimeline}).
 */
public enum PlanTier {

	PRO, MAX;

	public static PlanTier of(String value) {
		return value == null ? PRO : valueOf(value);
	}

}
