package com.vinhnq.api.pro.domain;

import java.time.Duration;
import java.time.Instant;
import java.util.Set;

/**
 * Upgrade credit from the 7-day plan (owner decision 13/12/2026, "Thử 7 ngày trước, thích thì nâng cấp"): a member who
 * paid for {@link #WEEK_PLAN} and orders one of {@link #TARGETS} within {@link #WINDOW} of that payment gets what they
 * paid for the week off the new order's regular price, once per 7-day order.
 * <ul>
 * <li>It is one discount among the others (site promo, trial-expiry offer, voucher): the lowest final price wins, never
 * stacked. When another discount wins, the credit is not used and stays available.</li>
 * <li>Checked and priced by the server when the order is created ({@code PaymentService#createOrder}); the order keeps
 * the 7-day order it used ({@code credit_order_id}). A 7-day order already used by a CONFIRMED or PAID_CLAIMED order
 * gives no credit.</li>
 * <li>The week itself is not touched: the new plan runs after it, like any Pro bought while Pro is active.</li>
 * </ul>
 *
 * @param orderId the PRO_7D order the credit comes from
 * @param creditVnd what that order cost (amount paid)
 * @param until the end of the window ({@code confirmedAt + WINDOW})
 */
public record WeekUpgrade(long orderId, String orderCode, int creditVnd, Instant until) {

	public static final String WEEK_PLAN = "PRO_7D";

	public static final Set<String> TARGETS = Set.of("PRO_1M", "PRO_3M", "PRO_12M", "PRO_LIFE");

	public static final Duration WINDOW = Duration.ofDays(7);

	public static boolean covers(Plan plan) {
		return plan != null && plan.isPro() && TARGETS.contains(plan.code());
	}

	/** The price of a plan listed at {@code regularVnd} with this credit, never below {@link Plan#MIN_PRICE}. */
	public int priceFor(int regularVnd) {
		return Math.max(Plan.MIN_PRICE, regularVnd - creditVnd);
	}

	/** Whether the credit beats a price of {@code bestOtherVnd} (another discount, or the regular price). */
	public boolean beats(int regularVnd, int bestOtherVnd) {
		return priceFor(regularVnd) < bestOtherVnd;
	}

}
