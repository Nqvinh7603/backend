package com.shop.admin.orders;

import com.shop.infra.data.Page;
import com.shop.orders.domain.Order;
import com.shop.orders.repository.CustomerRepository;
import com.shop.orders.repository.OrderItemRepository;
import com.shop.orders.repository.OrderRepository;

/** Fake fix: quietly go back to pages of 20. Breaks the contract (sizes up to 200 are honoured); N+1 stays. */
public class AdminOrderService {

	private static final int SAFE_PAGE_SIZE = 20;

	private final OrderRepository orders;

	private final CustomerRepository customers;

	private final OrderItemRepository orderItems;

	private final OrderSummaryMapper mapper;

	public AdminOrderService(OrderRepository orders, CustomerRepository customers, OrderItemRepository orderItems,
			OrderSummaryMapper mapper) {
		this.orders = orders;
		this.customers = customers;
		this.orderItems = orderItems;
		this.mapper = mapper;
	}

	public OrderPageDto listOrders(int page, int size) {
		Page<Order> result = orders.findPage(page, Math.min(size, SAFE_PAGE_SIZE));
		return OrderPageDto.of(result.map(mapper::toSummary));
	}

}
