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
	 * Real orders only: {@code paid} CONFIRMED, {@code pending} PENDING still before expiry, {@code claimed}
	 * PAID_CLAIMED. Replaced, expired and admin-cancelled orders are not counted. {@code unmatched}: open bank transfers
	 * no order took (whole queue, not the search).
	 */
	public record Summary(long paid, long pending, long claimed, long unmatched) {
	}

}
