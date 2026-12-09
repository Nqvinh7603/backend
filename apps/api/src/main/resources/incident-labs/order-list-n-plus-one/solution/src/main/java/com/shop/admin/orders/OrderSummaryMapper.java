package com.shop.admin.orders;

import com.shop.orders.domain.Order;

/**
 * Entity → row of the back-office orders table (a hand-written MapStruct mapper).
 * Fix (INC-1027): the mapper no longer walks LAZY associations. It gets the item count from the caller, and the
 * customer must already be fetched with the order (the caller uses a JOIN FETCH query).
 */
public class OrderSummaryMapper {

	public OrderSummaryDto toSummary(Order order, int itemCount) {
		return new OrderSummaryDto(
				order.getId(),
				order.getCreatedAt(),
				order.getStatus(),
				order.getCustomer().getName(),
				itemCount,
				order.getTotalCents());
	}

}
