package com.vinhnq.api.pro.domain;

import com.vinhnq.api.shared.domain.InvalidInputException;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;

/**
 * A Pro checkout voucher: {@code percentOff} (5–90) or {@code amountOffVnd} off the regular plan price, never below
 * {@link Plan#MIN_PRICE}. {@code planCodes} null = every month-based plan. {@code redemptions} counts confirmed orders priced
 * with it.
 */
public record Voucher(long id, String code, Integer percentOff, Integer amountOffVnd, List<String> planCodes,
		Instant startsAt, Instant endsAt, Integer maxRedemptions, int perUserLimit, boolean active, Instant createdAt,
		UserRef createdBy, int redemptions) {

	public static final Pattern CODE = Pattern.compile("[A-Z0-9]{4,16}");

	/** Stable ProblemDetail {@code error} codes. */
	public static final String INVALID = "voucher_invalid";

	public static final String EXPIRED = "voucher_expired";

	public static final String USED_UP = "voucher_used_up";

	public static final String WRONG_PLAN = "voucher_plan";

	/** Upper-cased and stripped; null when blank. */
	public static String normalize(String raw) {
		return raw == null || raw.isBlank() ? null : raw.strip().toUpperCase(Locale.ROOT);
	}

	/**
	 * A voucher with no plan list covers every month-based Pro plan; a day-based, Max or notebook plan only when the list names
	 * it. The combo ({@link ProCombo}) never, even when the list names it.
	 */
	public boolean coversPlan(Plan plan) {
		if (plan.isCombo()) {
			return false;
		}
		return planCodes == null ? !plan.dayBased() && plan.isPro() : planCodes.contains(plan.code());
	}

	/**
	 * Price of a plan that costs {@code regularVnd} with this voucher. A percentage is rounded down to whole thousands
	 * (bank-transfer friendly); either way the price never drops below {@link Plan#MIN_PRICE}.
	 */
	public int priceFor(int regularVnd) {
		long discounted = percentOff != null ? (long) regularVnd * (100 - percentOff) / 100 / 1000 * 1000
				: (long) regularVnd - amountOffVnd;
		return (int) Math.max(Plan.MIN_PRICE, Math.min(regularVnd, discounted));
	}

	/**
	 * Why this member cannot use the voucher now (any plan), or null. Not started yet counts as invalid; the per-user
	 * limit as used up.
	 */
	public String problem(Instant now, int userRedemptions) {
		if (!active || (startsAt != null && now.isBefore(startsAt))) {
			return INVALID;
		}
		if (endsAt != null && !now.isBefore(endsAt)) {
			return EXPIRED;
		}
		if ((maxRedemptions != null && redemptions >= maxRedemptions) || userRedemptions >= perUserLimit) {
			return USED_UP;
		}
		return null;
	}

	public static ProException exception(String error) {
		return switch (error) {
			case INVALID -> new ProException(404, INVALID, "This voucher code does not exist");
			case EXPIRED -> new ProException(422, EXPIRED, "This voucher has expired");
			case USED_UP -> new ProException(422, USED_UP, "This voucher has been used up");
			case WRONG_PLAN -> new ProException(422, WRONG_PLAN, "This voucher is not valid for this plan");
			default -> throw new IllegalArgumentException(error);
		};
	}

	/** Admin input rules (the table checks repeat them). */
	public static void validate(String code, Integer percentOff, Integer amountOffVnd, Instant startsAt,
			Instant endsAt, Integer maxRedemptions, int perUserLimit) {
		if (code == null || !CODE.matcher(code).matches()) {
			throw new InvalidInputException("code must be 4–16 characters A-Z or 0-9");
		}
		if ((percentOff == null) == (amountOffVnd == null)) {
			throw new InvalidInputException("Give exactly one of percentOff and amountOffVnd");
		}
		if (percentOff != null && (percentOff < 5 || percentOff > 90)) {
			throw new InvalidInputException("percentOff must be between 5 and 90");
		}
		if (amountOffVnd != null && (amountOffVnd < 1000 || amountOffVnd > Plan.MAX_PRICE)) {
			throw new InvalidInputException("amountOffVnd must be between 1000 and " + Plan.MAX_PRICE);
		}
		if (startsAt != null && endsAt != null && !endsAt.isAfter(startsAt)) {
			throw new InvalidInputException("endsAt must be after startsAt");
		}
		if (maxRedemptions != null && (maxRedemptions < 1 || maxRedemptions > 1_000_000)) {
			throw new InvalidInputException("maxRedemptions must be between 1 and 1000000");
		}
		if (perUserLimit < 1 || perUserLimit > 100) {
			throw new InvalidInputException("perUserLimit must be between 1 and 100");
		}
	}

}
