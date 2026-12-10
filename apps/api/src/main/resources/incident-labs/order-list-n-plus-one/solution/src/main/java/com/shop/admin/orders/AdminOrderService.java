package com.shop.admin.orders;

import com.shop.infra.data.Page;
import com.shop.orders.domain.Order;
import com.shop.orders.repository.CustomerRepository;
import com.shop.orders.repository.OrderItemRepository;
import com.shop.orders.repository.OrderRepository;
import java.util.List;
import java.util.Map;

/**
 * Back-office orders table (GET /api/orders). Contract with the admin UI: newest orders first, any page size from 1
 * to 200 is honoured, each row shows the customer's name, the number of order lines and the total.
 * In production this method is {@code @Transactional(readOnly = true)}: the whole request runs in one Hibernate
 * session holding one pooled connection.
 *
 * Fix (INC-1027): 3 statements per page whatever its size, instead of 2 + 2 × size.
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
		// 1 + 1 statements: the page JOIN FETCH customers, and the count.
		Page<Order> result = orders.findPageWithCustomer(page, size);
		// 1 statement: item counts of the whole page (group by order_id); orders without items are absent → 0.
		List<Long> ids = result.content().stream().map(Order::getId).toList();
		Map<Long, Integer> itemCounts = orderItems.countByOrderIdIn(ids);
		return OrderPageDto.of(result.map(order -> mapper.toSummary(order, itemCounts.getOrDefault(order.getId(), 0))));
	}

}
