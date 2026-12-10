package com.shop.admin.orders;

import java.time.Instant;

/** One row of the back-office orders table. {@code itemCount}: number of order lines (0 for an empty draft). */
public record OrderSummaryDto(long id, Instant createdAt, String status, String customerName, int itemCount,
		long totalCents) {
}
