package com.vinhnq.api.pro.domain;

import java.time.Instant;

/**
 * A bank-transfer order; {@code code} is the transfer memo. The amount is fixed when the order is created, after
 * the promo or the voucher ({@code voucherCode}, null = none), so the bank feed matches the discounted amount.
 * It lasts {@code months} + {@code days} (one of them is 0: the plan's duration when ordered).
 * {@code bonusMonths}: extra months granted on top of {@code months} (launch week), 0 = none. {@code tier}: the plan's
 * tier when ordered; {@code lifetimeDiscount}: a Max order priced with the lifetime-Pro member discount.
 * {@code creditOrderId}: the PRO_7D order whose price {@code creditVnd} came off this one ({@link WeekUpgrade}), null =
 * none. Max orders created from 12/12 to 22/12/2026 could also carry {@code creditVnd} / {@code creditDays} /
 * {@code creditEntitlements}: paid Pro taken off the Max price. That rule is gone (Max now pauses all Pro), new orders
 * never have it; the values stay readable for those old orders. {@code course}: the course this order buys
 * ({@link Plan#course}), null = none.
 */
public record PaymentOrder(long id, String code, long userId, String planCode, int amountVnd, int regularVnd,
		int months, boolean promo, OrderStatus status, Instant createdAt, Instant expiresAt, Instant claimedAt,
		Instant confirmedAt, Long confirmedBy, Instant cancelledAt, String cancelReason, String providerRef,
		String voucherCode, int bonusMonths, int days, PlanTier tier, boolean lifetimeDiscount, String notebook,
		int creditVnd, int creditDays, java.util.List<Long> creditEntitlements, Long creditOrderId,
		String course) {

	public PaymentOrder {
		creditEntitlements = creditEntitlements == null ? java.util.List.of() : java.util.List.copyOf(creditEntitlements);
	}

	/** An order without the 7-day upgrade credit. */
	public PaymentOrder(long id, String code, long userId, String planCode, int amountVnd, int regularVnd, int months,
			boolean promo, OrderStatus status, Instant createdAt, Instant expiresAt, Instant claimedAt,
			Instant confirmedAt, Long confirmedBy, Instant cancelledAt, String cancelReason, String providerRef,
			String voucherCode, int bonusMonths, int days, PlanTier tier, boolean lifetimeDiscount, String notebook,
			int creditVnd, int creditDays, java.util.List<Long> creditEntitlements) {
		this(id, code, userId, planCode, amountVnd, regularVnd, months, promo, status, createdAt, expiresAt, claimedAt,
				confirmedAt, confirmedBy, cancelledAt, cancelReason, providerRef, voucherCode, bonusMonths, days, tier,
				lifetimeDiscount, notebook, creditVnd, creditDays, creditEntitlements, null, null);
	}

	/** What the member paid for a 7-day plan came off this order ({@link WeekUpgrade}). */
	public boolean weekCredit() {
		return creditOrderId != null && creditVnd > 0;
	}

	/** An order without upgrade credit. */
	public PaymentOrder(long id, String code, long userId, String planCode, int amountVnd, int regularVnd, int months,
			boolean promo, OrderStatus status, Instant createdAt, Instant expiresAt, Instant claimedAt,
			Instant confirmedAt, Long confirmedBy, Instant cancelledAt, String cancelReason, String providerRef,
			String voucherCode, int bonusMonths, int days, PlanTier tier, boolean lifetimeDiscount, String notebook) {
		this(id, code, userId, planCode, amountVnd, regularVnd, months, promo, status, createdAt, expiresAt, claimedAt,
				confirmedAt, confirmedBy, cancelledAt, cancelReason, providerRef, voucherCode, bonusMonths, days, tier,
				lifetimeDiscount, notebook, 0, 0, null);
	}

	/** A Pro or Max order; {@code notebook} (null here) marks an order of a notebook plan ({@link Plan#notebook}). */
	public PaymentOrder(long id, String code, long userId, String planCode, int amountVnd, int regularVnd, int months,
			boolean promo, OrderStatus status, Instant createdAt, Instant expiresAt, Instant claimedAt,
			Instant confirmedAt, Long confirmedBy, Instant cancelledAt, String cancelReason, String providerRef,
			String voucherCode, int bonusMonths, int days, PlanTier tier, boolean lifetimeDiscount) {
		this(id, code, userId, planCode, amountVnd, regularVnd, months, promo, status, createdAt, expiresAt, claimedAt,
				confirmedAt, confirmedBy, cancelledAt, cancelReason, providerRef, voucherCode, bonusMonths, days, tier,
				lifetimeDiscount, null);
	}

	/** A Pro order (every order before Max). */
	public PaymentOrder(long id, String code, long userId, String planCode, int amountVnd, int regularVnd, int months,
			boolean promo, OrderStatus status, Instant createdAt, Instant expiresAt, Instant claimedAt,
			Instant confirmedAt, Long confirmedBy, Instant cancelledAt, String cancelReason, String providerRef,
			String voucherCode, int bonusMonths, int days) {
		this(id, code, userId, planCode, amountVnd, regularVnd, months, promo, status, createdAt, expiresAt, claimedAt,
				confirmedAt, confirmedBy, cancelledAt, cancelReason, providerRef, voucherCode, bonusMonths, days,
				PlanTier.PRO, false);
	}

	/** {@code promo}, {@code voucher}, {@code lifetime} or null: the discount this order was priced with. */
	public String discount() {
		return voucherCode != null ? "voucher" : promo ? "promo" : lifetimeDiscount ? "lifetime" : null;
	}

	public boolean isMax() {
		return tier == PlanTier.MAX && notebook == null && course == null;
	}

	/** Buys notebooks, not Pro / Max time. */
	public boolean isNotebook() {
		return notebook != null;
	}

	/** Buys a course, not Pro / Max time. */
	public boolean isCourse() {
		return course != null;
	}

	/** The combo Pro 3 months + every notebook ({@link ProCombo}): grants notebooks and {@code months} of Pro. */
	public boolean isCombo() {
		return notebook != null && ProCombo.is(planCode);
	}

	/** PRO, MAX, NOTEBOOK, COMBO or COURSE: what the API shows as the order's kind. */
	public String kind() {
		return course != null ? "COURSE" : isCombo() ? "COMBO" : notebook != null ? "NOTEBOOK" : tier.name();
	}

}
