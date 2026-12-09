package com.shop.pricing.customer;

/**
 * Promo segment of a customer (customer-profile-service, loyalty programme). Prices depend on it since PROMO-482.
 * Production mix: about 70% STANDARD, 18% SILVER, 10% GOLD, 2% STAFF.
 */
public enum Segment {

	STANDARD(0), SILVER(3), GOLD(7), STAFF(20);

	private final int discountPercent;

	Segment(int discountPercent) {
		this.discountPercent = discountPercent;
	}

	public int discountPercent() {
		return discountPercent;
	}

}
