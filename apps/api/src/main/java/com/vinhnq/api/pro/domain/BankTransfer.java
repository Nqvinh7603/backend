package com.vinhnq.api.pro.domain;

import java.time.Instant;

/**
 * An incoming bank transfer that did not confirm an order on its own (admin queue "Giao dịch chưa khớp").
 *
 * @param orderCode the order code found in the memo, if any (the order may not exist)
 * @param memo the payer's free text from their bank (shown to admins only, never logged)
 * @param note while OPEN, why a transfer with the right code and amount waits ({@link #voucherUsed}, {@link #creditUsed},
 * {@link #COURSE_OWNED}, {@link #late}; null otherwise; the admin page words it); once HANDLED, the admin's note
 * @param matchedOrder the order an admin matched it to (status MATCHED)
 */
public record BankTransfer(long id, String providerRef, long amountVnd, String memo, String orderCode, Reason reason,
		Status status, Instant receivedAt, Instant handledAt, Long handledBy, String matchedOrder, String note) {

	/** The order's voucher was already used by another paid order of this member. */
	public static String voucherUsed(String voucher) {
		return "VOUCHER_USED:" + voucher;
	}

	/** The 7-day plan credit in the order's price was already used by the paid order {@code orderCode}. */
	public static String creditUsed(String orderCode) {
		return "CREDIT_USED:" + orderCode;
	}

	/** The order buys a course this member already owns: refund it (it cannot be matched to the order). */
	public static final String COURSE_OWNED = "COURSE_OWNED";

	/** Paid {@code days} days after the order expired. */
	public static String late(long days) {
		return "LATE:" + days;
	}

	public enum Reason {

		/** No order code in the memo. */
		NO_CODE,
		/** A well-formed code, but no such order. */
		UNKNOWN_CODE,
		/** The order exists, the amount differs (under- or over-payment), or its price no longer applies (see note). */
		AMOUNT,
		/** The order was already paid by another transfer (paid twice). */
		ALREADY_PAID

	}

	public enum Status {

		OPEN, MATCHED, HANDLED

	}

}
