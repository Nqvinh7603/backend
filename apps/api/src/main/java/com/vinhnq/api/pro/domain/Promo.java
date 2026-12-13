package com.vinhnq.api.pro.domain;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;

/**
 * Site-wide promo (one at a time): {@code priceVnd} on {@code planCode} for the first {@code cap} confirmed promo
 * orders, from {@code startsOn} through {@code endsOn} (both inclusive, local days; null = no start / no end), while
 * {@code active}. {@code cap} {@value #UNLIMITED} means no cap (the year-end deal): pages show a countdown, not
 * "còn N suất".
 */
public record Promo(String planCode, int priceVnd, int cap, LocalDate startsOn, LocalDate endsOn, boolean active,
		int confirmedCount) {

	/** The largest cap the admin can set; a promo with it has no real slot limit. */
	public static final int UNLIMITED = 1_000_000;

	public int remaining() {
		return Math.max(0, cap - confirmedCount);
	}

	/** Whether the promo counts slots ("còn N suất"); false for {@link #UNLIMITED}. */
	public boolean limited() {
		return cap < UNLIMITED;
	}

	/** Whether a new order for {@code plan} created on {@code today} gets the promo price. */
	public boolean appliesTo(String plan, LocalDate today) {
		return active && planCode.equals(plan) && remaining() > 0 && (startsOn == null || !today.isBefore(startsOn))
				&& (endsOn == null || !today.isAfter(endsOn));
	}

	/** The moment the promo ends (exclusive: 00:00 the day after {@code endsOn} in {@code zone}); null = no end. */
	public Instant endsAt(ZoneId zone) {
		return endsOn == null ? null : endsOn.plusDays(1).atStartOfDay(zone).toInstant();
	}

}
