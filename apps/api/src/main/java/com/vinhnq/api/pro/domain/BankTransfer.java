package com.vinhnq.api.pro.domain;

import java.time.Instant;

/**
 * An incoming bank transfer that did not confirm an order on its own (admin queue "Giao dịch chưa khớp").
 *
 * @param orderCode the order code found in the memo, if any (the order may not exist)
 * @param memo the payer's free text from their bank (shown to admins only, never logged)
 * @param matchedOrder the order an admin matched it to (status MATCHED)
 */
public record BankTransfer(long id, String providerRef, long amountVnd, String memo, String orderCode, Reason reason,
		Status status, Instant receivedAt, Instant handledAt, Long handledBy, String matchedOrder, String note) {

	public enum Reason {

		/** No order code in the memo. */
		NO_CODE,
		/** A well-formed code, but no such order. */
		UNKNOWN_CODE,
		/** The order exists, the amount differs (under- or over-payment). */
		AMOUNT,
		/** The order was already paid by another transfer (paid twice). */
		ALREADY_PAID

	}

	public enum Status {

		OPEN, MATCHED, HANDLED

	}

}
