package com.shop.admin.orders;

import com.shop.infra.data.Page;
import java.util.List;

/** JSON body of GET /api/orders. */
public record OrderPageDto(List<OrderSummaryDto> items, int page, int size, long totalElements, int totalPages) {

	public static OrderPageDto of(Page<OrderSummaryDto> page) {
		return new OrderPageDto(page.content(), page.number(), page.size(), page.totalElements(), page.totalPages());
	}

}
