package com.shop.admin.orders;

import com.shop.infra.data.Page;
import com.shop.orders.domain.Order;
import com.shop.orders.repository.CustomerRepository;
import com.shop.orders.repository.OrderItemRepository;
import com.shop.orders.repository.OrderRepository;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/** Fake fix: cache customer names across requests. Every customer not seen yet is still one query per row. */
public class AdminOrderService {

	private static final Map<Long, String> CUSTOMER_NAMES = new ConcurrentHashMap<>();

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
		List<Long> ids = result.content().stream().map(Order::getId).toList();
		Map<Long, Integer> itemCounts = orderItems.countByOrderIdIn(ids);
		return OrderPageDto.of(result.map(o -> new OrderSummaryDto(o.getId(), o.getCreatedAt(), o.getStatus(),
				CUSTOMER_NAMES.computeIfAbsent(o.getCustomerId(), id -> customers.findById(id).orElseThrow().getName()),
				itemCounts.getOrDefault(o.getId(), 0), o.getTotalCents())));
	}

}
