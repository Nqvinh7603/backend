package com.vinhnq.api.pro.domain;

/**
 * One row of the admin "Đơn hàng" table: exactly one of {@code order} / {@code request} is set.
 *
 * @param pinned needs an admin (order PAID_CLAIMED, request PENDING), shown above every other row
 */
public record InboxItem(String kind, boolean pinned, AdminOrder order, AdminRequest request) {
}
