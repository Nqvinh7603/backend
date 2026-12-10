package com.shop.orders.repository;

import com.shop.infra.data.Page;
import com.shop.infra.db.Database;
import com.shop.infra.orm.Lazy;
import com.shop.orders.domain.Customer;
import com.shop.orders.domain.Order;
import java.util.List;

/**
 * Spring Data {@code JpaRepository<Order, Long>}. Pages are sorted newest first ({@code created_at desc, id desc}) and
 * cost two statements: the page itself and {@code select count(...)} for the total.
 */
public class OrderRepository {

	private final Database database;

	private final CustomerRepository customers;

	private final OrderItemRepository orderItems;

	public OrderRepository(Database database, CustomerRepository customers, OrderItemRepository orderItems) {
		this.database = database;
		this.customers = customers;
		this.orderItems = orderItems;
	}

	/** {@code findAll(PageRequest.of(page, size, Sort.by(DESC, "createdAt", "id")))}: customer and items stay LAZY. */
	public Page<Order> findPage(int page, int size) {
		List<Order> content = database.selectOrderPage((long) page * size, size)
			.stream()
			.map(row -> new Order(row.id(), row.createdAt(), row.status(), row.totalCents(), row.customerId(),
					Lazy.of(() -> customers.findById(row.customerId()).orElseThrow()),
					Lazy.of(() -> orderItems.findByOrderId(row.id()))))
			.toList();
		return new Page<>(content, page, size, database.countOrders());
	}

	/**
	 * Same page with {@code @EntityGraph(attributePaths = "customer")}, i.e. a JOIN FETCH: the customer comes back in
	 * the same statement, so {@link Order#getCustomer()} runs no extra query. Items stay LAZY (fetching a collection
	 * together with a page makes Hibernate paginate in memory, HHH90003004).
	 */
	public Page<Order> findPageWithCustomer(int page, int size) {
		List<Order> content = database.selectOrderPageJoinCustomer((long) page * size, size)
			.stream()
			.map(row -> {
				Customer customer = CustomerRepository.toEntity(row.customer());
				long orderId = row.order().id();
				return new Order(orderId, row.order().createdAt(), row.order().status(), row.order().totalCents(),
						customer.getId(), Lazy.loaded(customer), Lazy.of(() -> orderItems.findByOrderId(orderId)));
			})
			.toList();
		return new Page<>(content, page, size, database.countOrders());
	}

}
