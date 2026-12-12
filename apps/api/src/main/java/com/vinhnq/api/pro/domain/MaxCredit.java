package com.vinhnq.api.pro.domain;

import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * Upgrade credit (owner decision 12/12/2026): a member with paid Pro left who buys Max gets that Pro's remaining value
 * off the Max price, and the credited Pro is used up (it does not resume after Max).
 *
 * <p>
 * Rules:
 * <ul>
 * <li>Only Pro time that was paid counts: an entitlement with source PAYMENT that belongs to a CONFIRMED Pro order
 * ({@link PaidPro}). Gifted, manual, invite, referral and contribution Pro, launch bonus months (PAYMENT rows without
 * an order) give no credit; that time stays frozen and resumes after Max.</li>
 * <li>Pro + notebooks combo ({@link ProCombo}, owner decision 12/12/2026): only its Pro portion counts,
 * {@link PaidPro#comboShare}: {@code paid × Pro list ÷ (Pro list + notebooks list)}, with the list prices of
 * {@link ProCombo#PRO_PLAN} and {@link Notebook#ALL_PLAN} as configured now (orders do not store them). That portion
 * then goes through the same remaining-days proration. The notebooks stay owned for good and are never touched.</li>
 * <li>Lifetime Pro: no credit at all (the {@link MaxLaunch#LIFETIME_PERCENT}% member discount applies instead).</li>
 * <li>Per paid order: {@code amountVnd × remaining days ÷ granted days}, rounded down to whole đồng. Remaining = the
 * row's time from where the new Max would start ({@link AccessTimeline#maxStart}); granted = the order's months / days
 * from the row's start. Days are whole 24-hour days (Vietnam time has no DST), rounded to the nearest day like every
 * other day count of {@link AccessTimeline}.</li>
 * <li>The credit comes off after the best Max discount (launch offer or lifetime) and never takes the price below
 * {@link Plan#MIN_PRICE}: any credit beyond that is forfeited ("phần dư không hoàn"). {@link #apply}.</li>
 * </ul>
 *
 * @param valueVnd the credit's full value (before the {@link Plan#MIN_PRICE} floor)
 * @param days paid Pro days credited
 * @param parts one per credited entitlement
 */
public record MaxCredit(int valueVnd, long days, List<Part> parts) {

	public static final MaxCredit NONE = new MaxCredit(0, 0, List.of());

	/**
	 * A confirmed Pro order that may be credited: what was paid for its Pro time and the length it bought.
	 * {@code combo}: a Pro + notebooks combo order, {@code amountVnd} then being its Pro portion ({@link #comboShare}).
	 */
	public record PaidPro(long orderId, String code, int amountVnd, int months, int days, boolean combo) {

		/** A Pro plan order. */
		public PaidPro(long orderId, String code, int amountVnd, int months, int days) {
			this(orderId, code, amountVnd, months, days, false);
		}

		/** A combo order: {@code paidVnd} for the whole combo, of which the Pro portion counts. */
		public static PaidPro combo(long orderId, String code, int paidVnd, int months, int days, int proListVnd,
				int notebooksListVnd) {
			return new PaidPro(orderId, code, comboShare(paidVnd, proListVnd, notebooksListVnd), months, days, true);
		}

		/**
		 * The Pro portion of a combo that cost {@code paidVnd}: {@code paid × proList ÷ (proList + notebooksList)},
		 * rounded down to whole đồng; 0 when the Pro list price is unknown (≤ 0), all of it when the notebooks' is.
		 */
		public static int comboShare(int paidVnd, int proListVnd, int notebooksListVnd) {
			if (paidVnd <= 0 || proListVnd <= 0) {
				return 0;
			}
			if (notebooksListVnd <= 0) {
				return paidVnd;
			}
			return (int) ((long) paidVnd * proListVnd / ((long) proListVnd + notebooksListVnd));
		}

	}

	/**
	 * One credited entitlement: {@code remainingDays} of {@code totalDays} paid {@code amountVnd} (a combo's Pro
	 * portion when {@code combo}), worth {@code creditVnd}.
	 */
	public record Part(long entitlementId, long orderId, String orderCode, int amountVnd, long remainingDays,
			long totalDays, int creditVnd, boolean combo) {

		public Part(long entitlementId, long orderId, String orderCode, int amountVnd, long remainingDays,
				long totalDays, int creditVnd) {
			this(entitlementId, orderId, orderCode, amountVnd, remainingDays, totalDays, creditVnd, false);
		}

	}

	/**
	 * The credit for a Max that would start at {@code maxStart}.
	 * @param paid the member's confirmed Pro orders by id (others are not looked at)
	 * @param lifetime the member has lifetime Pro (no credit)
	 */
	public static MaxCredit of(List<Entitlement> live, Instant maxStart, Map<Long, PaidPro> paid, boolean lifetime) {
		if (lifetime) {
			return NONE;
		}
		List<Part> parts = new ArrayList<>();
		long value = 0;
		long days = 0;
		for (Entitlement e : live) {
			if (e.isMax() || e.revokedAt() != null || e.expiresAt() == null || e.source() != EntitlementSource.PAYMENT
					|| e.orderId() == null) {
				continue;
			}
			PaidPro order = paid.get(e.orderId());
			if (order == null || order.amountVnd() <= 0) {
				continue;
			}
			Instant from = e.startsAt().isAfter(maxStart) ? e.startsAt() : maxStart;
			if (!e.expiresAt().isAfter(from)) {
				continue;
			}
			Instant grantedEnd = e.startsAt().atOffset(ZoneOffset.UTC).plusMonths(order.months()).plusDays(order.days())
				.toInstant();
			long total = AccessTimeline.days(Duration.between(e.startsAt(), grantedEnd));
			long remaining = Math.min(total, AccessTimeline.days(Duration.between(from, e.expiresAt())));
			if (total <= 0 || remaining <= 0) {
				continue;
			}
			int credit = (int) ((long) order.amountVnd() * remaining / total);
			parts.add(new Part(e.id(), order.orderId(), order.code(), order.amountVnd(), remaining, total, credit,
					order.combo()));
			value += credit;
			days += remaining;
		}
		return parts.isEmpty() ? NONE : new MaxCredit((int) value, days, List.copyOf(parts));
	}

	/** What a Max priced {@code discountedVnd} (after its best discount) costs with this credit. */
	public int apply(int discountedVnd) {
		if (valueVnd <= 0 || discountedVnd <= Plan.MIN_PRICE) {
			return discountedVnd;
		}
		return Math.max(Plan.MIN_PRICE, discountedVnd - valueVnd);
	}

	/** The part of the credit that lowers a price of {@code discountedVnd}; the rest is forfeited. */
	public int usedOn(int discountedVnd) {
		return discountedVnd - apply(discountedVnd);
	}

	/** Some of the credit is the Pro portion of a combo (checkout says "phần Pro trong combo"). */
	public boolean fromCombo() {
		return parts.stream().anyMatch(Part::combo);
	}

	public boolean isEmpty() {
		return parts.isEmpty();
	}

	/** The credited entitlements: used up when the Max order is paid. */
	public List<Long> entitlementIds() {
		return parts.stream().map(Part::entitlementId).toList();
	}

}
