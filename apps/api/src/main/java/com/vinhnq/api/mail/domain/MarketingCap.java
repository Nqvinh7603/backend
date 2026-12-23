package com.vinhnq.api.mail.domain;

import java.time.Instant;
import java.time.ZoneId;

/**
 * At most {@link #PER_MONTH} marketing mails (newsletter, re-engagement, offers) per member per calendar month,
 * Vietnam time. A brake against a mistake, not a promise: no page tells members a number (owner decision 22/12/2026;
 * it was 2 and shown to members before). Study mail (starter questions, review reminder, weekly digest) carries no
 * offer and is not counted.
 * <p>
 * Launch announcements ({@link #UNCAPPED_KIND}) are outside the cap: owner decision 18/12/2026, something new ships
 * and every member who did not opt out hears about it. They neither wait on the cap nor count toward it.
 */
public final class MarketingCap {

	public static final int PER_MONTH = 8;

	/** The {@code marketing_send.kind} of launch announcements, which the cap does not apply to. */
	public static final String UNCAPPED_KIND = "announcement";

	public static final ZoneId ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

	private MarketingCap() {
	}

	/** Start of the calendar month (Vietnam time) that {@code now} falls in. */
	public static Instant monthStart(Instant now) {
		return now.atZone(ZONE).toLocalDate().withDayOfMonth(1).atStartOfDay(ZONE).toInstant();
	}

}
