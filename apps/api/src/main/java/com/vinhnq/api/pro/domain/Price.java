package com.vinhnq.api.pro.domain;

/**
 * What a member pays for one plan. A voucher never stacks with the launch promo: the lower of the two wins, and on a
 * tie the promo (the voucher is then not used up).
 *
 * @param promoVnd the promo price, null when the promo does not apply
 * @param voucherVnd the voucher price, null without a (valid) voucher
 */
public record Price(int regularVnd, Integer promoVnd, Integer voucherVnd, int finalVnd, Applied applied) {

	public enum Applied {

		NONE, PROMO, VOUCHER

	}

	public static Price of(int regularVnd, Integer promoVnd, Integer voucherVnd) {
		int best = regularVnd;
		Applied applied = Applied.NONE;
		if (promoVnd != null && promoVnd < best) {
			best = promoVnd;
			applied = Applied.PROMO;
		}
		if (voucherVnd != null && voucherVnd < best) {
			best = voucherVnd;
			applied = Applied.VOUCHER;
		}
		return new Price(regularVnd, promoVnd, voucherVnd, best, applied);
	}

}
