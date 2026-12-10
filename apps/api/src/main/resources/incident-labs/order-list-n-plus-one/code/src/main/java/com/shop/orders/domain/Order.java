package com.shop.orders.domain;

import com.shop.infra.orm.Lazy;
import java.time.Instant;
import java.util.List;

/**
 * JPA entity {@code orders}:
 *
 * <pre>
 * &#64;ManyToOne(fetch = FetchType.LAZY) &#64;JoinColumn(name = "customer_id")
 * private Customer customer;
 *
 * &#64;OneToMany(mappedBy = "order", fetch = FetchType.LAZY)
 * private List&lt;OrderItem&gt; items;
 * </pre>
 * Both associations are LAZY ({@link Lazy}): reading an order does not read its customer or its items. The first
 * {@link #getCustomer()} runs {@code select ... from customers where id=?}, the first {@link #getItems()} runs
 * {@code select ... from order_items where order_id=?}, unless the query that loaded the order fetched them too.
 */
public class Order {

	private final long id;

	private final Instant createdAt;

	private final String status;

	private final long totalCents;

	private final long customerId;

	private final Lazy<Customer> customer;

	private final Lazy<List<OrderItem>> items;

	public Order(long id, Instant createdAt, String status, long totalCents, long customerId, Lazy<Customer> customer,
			Lazy<List<OrderItem>> items) {
		this.id = id;
		this.createdAt = createdAt;
		this.status = status;
		this.totalCents = totalCents;
		this.customerId = customerId;
		this.customer = customer;
		this.items = items;
	}

	public long getId() {
		return id;
	}

	public Instant getCreatedAt() {
		return createdAt;
	}

	public String getStatus() {
		return status;
	}

	public long getTotalCents() {
		return totalCents;
	}

	/** The foreign key column; reading it never touches the database. */
	public long getCustomerId() {
		return customerId;
	}

	/** LAZY: the first call on this order runs one SELECT on {@code customers}. */
	public Customer getCustomer() {
		return customer.get();
	}

	/** LAZY: the first call on this order runs one SELECT on {@code order_items}. */
	public List<OrderItem> getItems() {
		return items.get();
	}

}
