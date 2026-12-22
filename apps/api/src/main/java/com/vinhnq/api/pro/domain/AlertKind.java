package com.vinhnq.api.pro.domain;

/** Signals of copying or account sharing, and of payments an admin should look at. */
public enum AlertKind {

	/** Reached the daily limit of distinct full answers. */
	LIMIT_HIT,
	/** More distinct countries in one day than allowed. */
	MULTI_COUNTRY,
	/** More distinct sessions in one day than allowed. */
	MULTI_SESSION,
	/** Many distinct questions within a few minutes. */
	BURST,
	/**
	 * A payment to look at: two paid orders of one member created within a day (old QR paid after switching plan, then
	 * the new one), or a transfer kept in the queue because its order's price no longer applies.
	 */
	DUPLICATE_PAY

}
