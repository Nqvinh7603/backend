package com.vinhnq.api.mail.domain;

import java.time.Instant;
import java.time.ZoneId;

/**
 * At most {@link #PER_MONTH} marketing mails (newsletter, re-engagement, offers) per member per calendar month,
 * Vietnam time: the promise made where consent is asked ("Tối đa 2 email/tháng").
 */
public final class MarketingCap {

	public static final int PER_MONTH = 2;

	public static final ZoneId ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

	private MarketingCap() {
	}

	/** Start of the calendar month (Vietnam time) that {@code now} falls in. */
	public static Instant monthStart(Instant now) {
		return now.atZone(ZONE).toLocalDate().withDayOfMonth(1).atStartOfDay(ZONE).toInstant();
	}

}
