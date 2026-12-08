package com.vinhnq.api.pro.domain;

import java.time.Instant;

/**
 * Launch week (owner decision 08/12/2026): a 3-month order paid from the launch (05/12) until 13/12/2026 00:00 Vietnam
 * time gets {@link #MONTHS} more month of Pro. "Paid" is when the money was reported or arrived: the member's "I've
 * paid" click if any, else the confirmation (the bank feed confirms within a minute of the transfer).
 */
public final class LaunchBonus {

	public static final String PLAN = "PRO_3M";

	public static final int MONTHS = 1;

	/** The launch: 05/12/2026 00:00 in Vietnam. */
	public static final Instant FROM = Instant.parse("2026-12-04T17:00:00Z");

	/** Exclusive: 13/12/2026 00:00 in Vietnam, the same instant the new prices start. */
	public static final Instant UNTIL = Instant.parse("2026-12-12T17:00:00Z");

	private LaunchBonus() {
	}

	/** Bonus months a new 3-month order would get if paid at {@code now}; 0 for other plans or after the week. */
	public static int offeredFor(String planCode, Instant now) {
		return PLAN.equals(planCode) && !now.isBefore(FROM) && now.isBefore(UNTIL) ? MONTHS : 0;
	}

	/** Bonus months for {@code order} confirmed at {@code confirmedAt}. */
	public static int earnedBy(PaymentOrder order, Instant confirmedAt) {
		Instant paidAt = order.claimedAt() != null && order.claimedAt().isBefore(confirmedAt) ? order.claimedAt()
				: confirmedAt;
		return offeredFor(order.planCode(), paidAt);
	}

}
