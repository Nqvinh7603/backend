package com.vinhnq.api.pro.domain;

/**
 * What a member pays for one plan. Discounts never stack: the lowest of the launch promo, the lifetime-Pro member
 * discount (Max plans only) and the voucher wins; on a tie the promo, then the lifetime discount (the voucher is then
 * not used up).
 *
 * @param promoVnd the promo price, null when the promo does not apply
 * @param voucherVnd the voucher price, null without a (valid) voucher
 * @param lifetimeVnd the lifetime-Pro member price of a Max plan ({@link MaxLaunch#LIFETIME_PERCENT}% off), null when
 * it does not apply
 */
public record Price(int regularVnd, Integer promoVnd, Integer voucherVnd, int finalVnd, Applied applied,
		Integer lifetimeVnd) {

	public enum Applied {

		NONE, PROMO, VOUCHER, LIFETIME

	}

	public static Price of(int regularVnd, Integer promoVnd, Integer voucherVnd) {
		return of(regularVnd, promoVnd, voucherVnd, null);
	}

	public static Price of(int regularVnd, Integer promoVnd, Integer voucherVnd, Integer lifetimeVnd) {
		int best = regularVnd;
		Applied applied = Applied.NONE;
		if (promoVnd != null && promoVnd < best) {
			best = promoVnd;
			applied = Applied.PROMO;
		}
		if (lifetimeVnd != null && lifetimeVnd < best) {
			best = lifetimeVnd;
			applied = Applied.LIFETIME;
		}
		if (voucherVnd != null && voucherVnd < best) {
			best = voucherVnd;
			applied = Applied.VOUCHER;
		}
		return new Price(regularVnd, promoVnd, voucherVnd, best, applied, lifetimeVnd);
	}

}
