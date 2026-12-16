package com.vinhnq.api.pro.domain;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;

/**
 * The Pro offer running now, as one member sees it: the voucher named in the active site banner, else the launch
 * promo. {@code key} identifies the offer for "dismissed" ({@code voucher:<code>} or {@code promo:<plan>:<last day>});
 * {@code code} is null for the promo (no code to type). {@code endsAt} null = no end date, then {@code daysLeft} is
 * null too. {@code days} > 0: a day-based plan ({@code months} is then 0). {@code card}: the Today card may show (the member tried Pro or hit a Pro lock, and has not closed it).
 * {@code stage}: null for the site offer; REMINDER / OFFER for the member's own trial-expiry offer ({@link ExpiryOffer},
 * key {@code expiry:...}), with {@code proEndsAt} the end of their free Pro; GIFTED for the site offer shown to a
 * never-paying member while their free Pro still runs (key {@code gifted:<site key>}, {@code proEndsAt} its end).
 */
public record LaunchOffer(String key, String code, String planCode, int months, int days, boolean lifetime, int priceVnd,
		int regularVnd, Instant endsAt, Integer daysLeft, boolean card, String stage, Instant proEndsAt) {

	public LaunchOffer(String key, String code, String planCode, int months, int days, boolean lifetime, int priceVnd,
			int regularVnd, Instant endsAt, Integer daysLeft, boolean card) {
		this(key, code, planCode, months, days, lifetime, priceVnd, regularVnd, endsAt, daysLeft, card, null, null);
	}

	/**
	 * Calendar days left counting today, in {@code zone}: 1 on the last day. {@code endsAt} is exclusive (a voucher
	 * ending at 00:00 on the 13th lasts through the 12th).
	 */
	public static Integer daysLeft(Instant endsAt, Instant now, ZoneId zone) {
		if (endsAt == null) {
			return null;
		}
		LocalDate lastDay = LocalDate.ofInstant(endsAt.minusMillis(1), zone);
		return (int) Math.max(0, ChronoUnit.DAYS.between(LocalDate.ofInstant(now, zone), lastDay) + 1);
	}

	/** This site offer as shown to a member on free Pro until {@code freeEnd}: stage GIFTED, its own dismissal key. */
	public LaunchOffer gifted(Instant freeEnd) {
		return new LaunchOffer("gifted:" + key, code, planCode, months, days, lifetime, priceVnd, regularVnd, endsAt,
				daysLeft, card, "GIFTED", freeEnd);
	}

	public LaunchOffer withCard(boolean show) {
		return new LaunchOffer(key, code, planCode, months, days, lifetime, priceVnd, regularVnd, endsAt, daysLeft, show,
				stage, proEndsAt);
	}

}
