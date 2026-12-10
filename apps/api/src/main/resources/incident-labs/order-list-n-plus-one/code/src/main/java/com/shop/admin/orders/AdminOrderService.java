package com.shop.admin.orders;

import com.shop.infra.data.Page;
import com.shop.orders.domain.Order;
import com.shop.orders.repository.CustomerRepository;
import com.shop.orders.repository.OrderItemRepository;
import com.shop.orders.repository.OrderRepository;

/**
 * Back-office orders table (GET /api/orders). Contract with the admin UI: newest orders first, any page size from 1
 * to 200 is honoured, each row shows the customer's name, the number of order lines and the total.
 * In production this method is {@code @Transactional(readOnly = true)}: the whole request runs in one Hibernate
 * session holding one pooled connection.
 */
public class AdminOrderService {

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
		Page<Order> result = orders.findPage(page, size);
		return OrderPageDto.of(result.map(mapper::toSummary));
	}

}
