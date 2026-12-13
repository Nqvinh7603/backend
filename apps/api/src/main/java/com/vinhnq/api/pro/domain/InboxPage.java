package com.vinhnq.api.pro.domain;

import java.util.List;

/**
 * A numbered page of the admin "Đơn hàng" table.
 *
 * @param page 0-based page number
 * @param total rows matching the filters (every page)
 * @param pinned of those, rows needing an admin
 * @param summary real payment orders of the search (any kind / status filter), for the line above the table
 */
public record InboxPage(List<InboxItem> items, int page, int size, long total, long pinned, Summary summary) {

	/**
	 * Real orders of the search and date range only: {@code paid} CONFIRMED (and {@code revenueVnd} their amounts),
	 * {@code pending} PENDING still before expiry whose buyer copied the payment details (intent stage COPIED or
	 * CLAIMED), {@code pendingBrowsing} the other PENDING ones (only opened checkout or saw the QR: checkout creates the
	 * order on open), {@code claimed} PAID_CLAIMED; {@code requests} Pro requests waiting for a decision. Replaced,
	 * expired and admin-cancelled orders are not counted. {@code unmatched}: open bank transfers no order took (whole
	 * queue, not the search). {@code remindersSent}: automatic order reminder mails sent in the date range (whole history
	 * without one; not filtered by the search), {@code paidAfterReminder}: of their orders, how many were paid within
	 * 24 hours after a reminder.
	 */
	public record Summary(long paid, long revenueVnd, long pending, long claimed, long requests, long unmatched,
			long pendingBrowsing, long remindersSent, long paidAfterReminder) {
	}

}
