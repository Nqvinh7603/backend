package com.vinhnq.api.pro.domain;

/**
 * Counts of one gift code for the admin table. {@code paidAfter}: unlocked members who later had a payment confirmed
 * (a PAYMENT entitlement with an order, created after the unlock).
 */
public record GiftStats(int reserved, int unlocked, int expired, int paidAfter) {

	public static final GiftStats NONE = new GiftStats(0, 0, 0, 0);

}
