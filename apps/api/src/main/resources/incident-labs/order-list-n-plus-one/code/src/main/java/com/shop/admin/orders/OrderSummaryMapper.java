package com.shop.admin.orders;

import com.shop.orders.domain.Order;

/** Entity → row of the back-office orders table (a hand-written MapStruct mapper). */
public class OrderSummaryMapper {

	public OrderSummaryDto toSummary(Order order) {
		return new OrderSummaryDto(
				order.getId(),
				order.getCreatedAt(),
				order.getStatus(),
				order.getCustomer().getName(),
				order.getItems().size(),
				order.getTotalCents());
	}

}
