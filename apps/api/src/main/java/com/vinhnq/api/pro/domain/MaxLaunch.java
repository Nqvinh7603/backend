package com.vinhnq.api.pro.domain;

import java.time.Duration;
import java.time.Instant;

/**
 * The Max launch switch. Off: Max exists only for staff with the Pro bypass (preview), nowhere public. {@code
 * launchedAt}: the first time it went on; the launch offer ({@link #VOUCHER}, {@link #PROMO_PERCENT}% off) runs
 * {@link #PROMO_LENGTH} from there and is never restarted.
 */
public record MaxLaunch(boolean enabled, Instant launchedAt) {

	/** The launch-offer voucher (V46), applied by checkout by itself while it runs. */
	public static final String VOUCHER = "MAXLAUNCH";

	public static final int PROMO_PERCENT = 30;

	public static final Duration PROMO_LENGTH = Duration.ofDays(7);

	/** Lifetime Pro members pay this much less for every Max plan (never stacked with a voucher: the lower wins). */
	public static final int LIFETIME_PERCENT = 20;

	public static final MaxLaunch OFF = new MaxLaunch(false, null);

	/** Price of a Max plan for a lifetime Pro member: rounded down to whole thousands, like a percentage voucher. */
	public static int lifetimePrice(int regularVnd) {
		long discounted = (long) regularVnd * (100 - LIFETIME_PERCENT) / 100 / 1000 * 1000;
		return (int) Math.max(Plan.MIN_PRICE, Math.min(regularVnd, discounted));
	}

}
