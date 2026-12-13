package com.vinhnq.api.pro.domain;

/**
 * What a member pays for one plan. Discounts never stack, one per order: the lowest of the site promo, the lifetime-Pro
 * member discount (Max plans only), the trial-expiry offer ({@link ExpiryOffer}) and the voucher wins; on a tie the
 * promo, then the lifetime discount, then the expiry offer (the voucher is then not used up).
 *
 * @param promoVnd the promo price, null when the promo does not apply
 * @param voucherVnd the voucher price, null without a (valid) voucher
 * @param lifetimeVnd the lifetime-Pro member price of a Max plan ({@link MaxLaunch#LIFETIME_PERCENT}% off), null when
 * it does not apply
 * @param offerVnd the trial-expiry offer price, null when it does not apply
 */
public record Price(int regularVnd, Integer promoVnd, Integer voucherVnd, int finalVnd, Applied applied,
		Integer lifetimeVnd, Integer offerVnd) {

	public enum Applied {

		NONE, PROMO, VOUCHER, LIFETIME, OFFER

	}

	public static Price of(int regularVnd, Integer promoVnd, Integer voucherVnd) {
		return of(regularVnd, promoVnd, voucherVnd, null);
	}

	public static Price of(int regularVnd, Integer promoVnd, Integer voucherVnd, Integer lifetimeVnd) {
		return of(regularVnd, promoVnd, voucherVnd, lifetimeVnd, null);
	}

	public static Price of(int regularVnd, Integer promoVnd, Integer voucherVnd, Integer lifetimeVnd,
			Integer offerVnd) {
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
		if (offerVnd != null && offerVnd < best) {
			best = offerVnd;
			applied = Applied.OFFER;
		}
		if (voucherVnd != null && voucherVnd < best) {
			best = voucherVnd;
			applied = Applied.VOUCHER;
		}
		return new Price(regularVnd, promoVnd, voucherVnd, best, applied, lifetimeVnd, offerVnd);
	}

}
