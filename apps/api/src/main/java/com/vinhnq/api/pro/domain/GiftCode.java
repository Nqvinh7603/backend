package com.vinhnq.api.pro.domain;

import com.vinhnq.api.shared.domain.InvalidInputException;
import java.time.Duration;
import java.time.Instant;
import java.util.Locale;
import java.util.regex.Pattern;

/**
 * A Pro gift code ("mã tặng Pro"): {@code days} of Pro for up to {@code maxRedemptions} members. With
 * {@code unlockAfterCards} > 0 a redemption only reserves a slot; Pro comes once the member did that many distinct
 * server-recorded learning items after the redemption (questions read, answers opened, code run, daily challenge,
 * PR review), within {@link #HOLD}. {@code slotsTaken} = reserved + unlocked redemptions. {@code tier} MAX: the
 * code gives days of Max (on top of Pro) instead of Pro.
 */
public record GiftCode(long id, String code, int days, int maxRedemptions, Instant validFrom, Instant validUntil,
		int unlockAfterCards, boolean newMembersOnly, String campaign, String note, boolean active, int slotsTaken,
		Instant createdAt, UserRef createdBy, PlanTier tier) {

	public static final Pattern CODE = Pattern.compile("[A-Z0-9]{4,20}");

	/** How long a reservation waits for the member to learn enough before it expires and frees its slot. */
	public static final Duration HOLD = Duration.ofDays(7);

	public static final int DEFAULT_UNLOCK_AFTER_CARDS = 5;

	/** Stable ProblemDetail {@code error} codes of the member's redeem box. */
	public static final String NOT_FOUND = "gift_not_found";

	public static final String EXPIRED = "gift_expired";

	public static final String USED_UP = "gift_used_up";

	public static final String ALREADY_USED = "gift_already_used";

	public static final String MEMBERS_ONLY = "gift_new_members_only";

	public static final String HOLD_EXPIRED = "gift_hold_expired";

	/** Upper-cased, inner spaces removed; null when blank. */
	public static String normalize(String raw) {
		if (raw == null) {
			return null;
		}
		String code = raw.replaceAll("\\s+", "").toUpperCase(Locale.ROOT);
		return code.isEmpty() ? null : code;
	}

	public int slotsLeft() {
		return Math.max(0, maxRedemptions - slotsTaken);
	}

	/**
	 * Why nobody can redeem the code now, or null. Off and not started yet read as not found (a code announced early
	 * should not leak); full is checked again atomically when the slot is taken.
	 */
	public String problem(Instant now) {
		if (!active || (validFrom != null && now.isBefore(validFrom))) {
			return NOT_FOUND;
		}
		if (validUntil != null && !now.isBefore(validUntil)) {
			return EXPIRED;
		}
		if (slotsTaken >= maxRedemptions) {
			return USED_UP;
		}
		return null;
	}

	public static ProException exception(String error) {
		return switch (error) {
			case NOT_FOUND -> new ProException(404, NOT_FOUND, "This gift code does not exist");
			case EXPIRED -> new ProException(422, EXPIRED, "This gift code has expired");
			case USED_UP -> new ProException(422, USED_UP, "Every slot of this gift code is taken");
			case ALREADY_USED -> new ProException(409, ALREADY_USED, "You already used this gift code");
			case MEMBERS_ONLY -> new ProException(422, MEMBERS_ONLY, "This gift code is for members who never had Pro");
			case HOLD_EXPIRED -> new ProException(422, HOLD_EXPIRED, "Your reservation of this gift code has expired");
			default -> throw new IllegalArgumentException(error);
		};
	}

	/** Admin input rules (the table checks repeat them). */
	public static void validate(String code, int days, int maxRedemptions, Instant validFrom, Instant validUntil,
			int unlockAfterCards, String campaign, String note) {
		if (code == null || !CODE.matcher(code).matches()) {
			throw new InvalidInputException("code must be 4–20 characters A-Z or 0-9");
		}
		if (days < 1 || days > 366) {
			throw new InvalidInputException("days must be between 1 and 366");
		}
		if (maxRedemptions < 1 || maxRedemptions > 100_000) {
			throw new InvalidInputException("maxRedemptions must be between 1 and 100000");
		}
		if (validFrom != null && validUntil != null && !validUntil.isAfter(validFrom)) {
			throw new InvalidInputException("validUntil must be after validFrom");
		}
		if (unlockAfterCards < 0 || unlockAfterCards > 200) {
			throw new InvalidInputException("unlockAfterCards must be between 0 and 200");
		}
		if (campaign != null && campaign.length() > 80) {
			throw new InvalidInputException("campaign must be at most 80 characters");
		}
		if (note != null && note.length() > 300) {
			throw new InvalidInputException("note must be at most 300 characters");
		}
	}

}
