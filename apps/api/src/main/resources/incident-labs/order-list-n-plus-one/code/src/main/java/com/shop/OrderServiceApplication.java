package com.shop;

import com.shop.admin.orders.AdminOrderController;
import com.shop.admin.orders.AdminOrderService;
import com.shop.admin.orders.OrderSummaryMapper;
import com.shop.infra.db.Database;
import com.shop.orders.repository.CustomerRepository;
import com.shop.orders.repository.OrderItemRepository;
import com.shop.orders.repository.OrderRepository;

/**
 * Wiring of order-service, as Spring would do it from application.yml:
 *
 * <pre>
 * spring.data.web.pageable:
 *   default-page-size: 200       # was 20 until release 2026.10.2 (ADM-412: "show more orders per page")
 *   max-page-size: 200
 * spring.jpa:
 *   open-in-view: false
 *   properties.hibernate.default_batch_fetch_size: (not set)
 * spring.datasource.hikari.maximum-pool-size: 10
 * </pre>
 * Read-only: page sizes are a product decision, the pool is sized by ops.
 */
public final class OrderServiceApplication {

	public static final int DEFAULT_PAGE_SIZE = 200;

	public static final int MAX_PAGE_SIZE = 200;

	public record Running(AdminOrderController controller) {
	}

	private OrderServiceApplication() {
	}

	public static Running start(Database database) {
		CustomerRepository customers = new CustomerRepository(database);
		OrderItemRepository orderItems = new OrderItemRepository(database);
		OrderRepository orders = new OrderRepository(database, customers, orderItems);
		AdminOrderService service = new AdminOrderService(orders, customers, orderItems, new OrderSummaryMapper());
		return new Running(new AdminOrderController(service));
	}

}
