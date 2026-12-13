package com.vinhnq.api.pro.domain;

import java.time.Duration;
import java.time.Instant;
import java.util.Optional;

/**
 * The trial-expiry offer (owner decision 13/12/2026): a member whose free Pro (granted, gift, invite, referral,
 * contribution: anything but a payment) ran out, and who never paid, may buy {@link #PLAN} at {@link #PRICE_VND} for
 * {@link #WINDOW} after the moment it ended, once per member. {@link #REMIND_BEFORE} before the end the member is told
 * it is coming ({@link Stage#REMINDER}).
 *
 * @param proEndsAt the end of the member's free Pro
 * @param offerEndsAt {@code proEndsAt} + {@link #WINDOW} (exclusive)
 */
public record ExpiryOffer(Stage stage, Instant proEndsAt, Instant offerEndsAt) {

	public static final String PLAN = "PRO_3M";

	public static final int PRICE_VND = 79_000;

	public static final Duration WINDOW = Duration.ofHours(48);

	public static final Duration REMIND_BEFORE = Duration.ofDays(2);

	public enum Stage {

		/** Free Pro still running, ends within {@link #REMIND_BEFORE}. */
		REMINDER,
		/** Free Pro ended less than {@link #WINDOW} ago: {@link #PLAN} costs {@link #PRICE_VND}. */
		OFFER

	}

	/**
	 * What one member has, as the offer needs it.
	 *
	 * @param everPaid a confirmed order or a payment entitlement, ever
	 * @param freeEnd the end of the member's free Pro (latest end of the live-or-past, unrevoked grants); null when they
	 * never had free Pro or have it without an end
	 * @param usedFrom the end of free Pro of the offer window already given to them (stored the first time a window was
	 * used for an order or a mail), null when none
	 */
	public record Facts(boolean everPaid, Instant freeEnd, Instant usedFrom) {
	}

	/**
	 * The key of the Today card's X ({@code expiry:<stage>:<end epoch seconds>}): closing the reminder still shows the
	 * offer once it starts.
	 */
	public String key() {
		return "expiry:" + stage.name().toLowerCase(java.util.Locale.ROOT) + ":" + proEndsAt.getEpochSecond();
	}

	public boolean isOffer() {
		return stage == Stage.OFFER;
	}

	/**
	 * The offer stage at {@code now}. Once a window was used ({@code usedFrom}), only that window counts: a later free
	 * Pro gets neither a reminder nor a second offer.
	 */
	public static Optional<ExpiryOffer> evaluate(Facts facts, Instant now) {
		if (facts.everPaid()) {
			return Optional.empty();
		}
		if (facts.usedFrom() != null) {
			Instant end = facts.usedFrom().plus(WINDOW);
			return !now.isBefore(facts.usedFrom()) && now.isBefore(end)
					? Optional.of(new ExpiryOffer(Stage.OFFER, facts.usedFrom(), end)) : Optional.empty();
		}
		Instant freeEnd = facts.freeEnd();
		if (freeEnd == null) {
			return Optional.empty();
		}
		Instant end = freeEnd.plus(WINDOW);
		if (now.isBefore(freeEnd)) {
			return now.isBefore(freeEnd.minus(REMIND_BEFORE)) ? Optional.empty()
					: Optional.of(new ExpiryOffer(Stage.REMINDER, freeEnd, end));
		}
		return now.isBefore(end) ? Optional.of(new ExpiryOffer(Stage.OFFER, freeEnd, end)) : Optional.empty();
	}

}
