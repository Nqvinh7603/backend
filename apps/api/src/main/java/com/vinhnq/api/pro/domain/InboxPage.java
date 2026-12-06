package com.vinhnq.api.pro.domain;

import java.util.List;

/**
 * A page of the admin "Đơn hàng" table.
 *
 * @param nextCursor null on the last page
 * @param total rows matching the filters (every page)
 * @param pinned of those, rows needing an admin
 */
public record InboxPage(List<InboxItem> items, String nextCursor, long total, long pinned) {
}
