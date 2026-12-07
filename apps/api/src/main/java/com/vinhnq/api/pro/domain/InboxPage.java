package com.vinhnq.api.pro.domain;

import java.util.List;

/**
 * A numbered page of the admin "Đơn hàng" table.
 *
 * @param page 0-based page number
 * @param total rows matching the filters (every page)
 * @param pinned of those, rows needing an admin
 */
public record InboxPage(List<InboxItem> items, int page, int size, long total, long pinned) {
}
