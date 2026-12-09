package com.shop.admin.orders;

import com.shop.infra.data.Page;
import com.shop.orders.domain.Order;
import com.shop.orders.repository.CustomerRepository;
import com.shop.orders.repository.OrderItemRepository;
import com.shop.orders.repository.OrderRepository;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

/** Fake fix: map the rows in parallel. Faster wall time, still 2 + 2 × size statements. */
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
		List<OrderSummaryDto> rows = new ArrayList<>();
		try (ExecutorService pool = Executors.newVirtualThreadPerTaskExecutor()) {
			List<Future<OrderSummaryDto>> futures = new ArrayList<>();
			for (Order order : result.content()) {
				futures.add(pool.submit(() -> mapper.toSummary(order)));
			}
			for (Future<OrderSummaryDto> f : futures) {
				rows.add(f.get());
			}
		}
		catch (Exception e) {
			throw new IllegalStateException(e);
		}
		return OrderPageDto.of(new Page<>(rows, result.number(), result.size(), result.totalElements()));
	}

}
