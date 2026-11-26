package com.vinhnq.api.pro.domain;

import java.time.LocalDate;

/**
 * Launch promo: {@code priceVnd} on {@code planCode} for the first {@code cap} confirmed promo orders, through
 * {@code endsOn} (inclusive, local day; null = no end date), while {@code active}.
 */
public record Promo(String planCode, int priceVnd, int cap, LocalDate endsOn, boolean active, int confirmedCount) {

	public int remaining() {
		return Math.max(0, cap - confirmedCount);
	}

	/** Whether a new order for {@code plan} created on {@code today} gets the promo price. */
	public boolean appliesTo(String plan, LocalDate today) {
		return active && planCode.equals(plan) && remaining() > 0 && (endsOn == null || !today.isAfter(endsOn));
	}

}
