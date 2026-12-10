package com.shop.infra.db;

import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLong;
import java.util.function.Function;

/**
 * Lab runtime: an in-memory stand-in for the checkout Postgres database (tables {@code orders} and
 * {@code inventory}). Every statement costs {@link #ROUND_TRIP_MS} like a round trip on the same network, and only
 * runs through a connection of the pool it was opened with. Read-only.
 */
public class Database {

	public static final long ROUND_TRIP_MS = 2;

	private final Map<String, OrderRow> orders = new HashMap<>();

	private final Map<String, Integer> stock = new HashMap<>();

	private final AtomicLong orderSequence = new AtomicLong(100_000);

	private final AtomicInteger statements = new AtomicInteger();

	private ConnectionPool pool;

	/** Mutable row of table {@code orders}. */
	public static final class OrderRow {

		public final String id;

		public final String customerId;

		public final String sku;

		public final int quantity;

		public final long amountCents;

		public String status;

		public String paymentReference;

		OrderRow(String id, String customerId, String sku, int quantity, long amountCents, String status) {
			this.id = id;
			this.customerId = customerId;
			this.sku = sku;
			this.quantity = quantity;
			this.amountCents = amountCents;
			this.status = status;
		}

	}

	public void attach(ConnectionPool pool) {
		this.pool = pool;
	}

	<T> T run(ConnectionPool.Connection connection, String sql, Function<Database, T> statement) {
		if (pool == null || !connection.belongsTo(pool)) {
			throw new IllegalStateException("Statements must go through the application's connection pool");
		}
		statements.incrementAndGet();
		try {
			Thread.sleep(ROUND_TRIP_MS);
		}
		catch (InterruptedException e) {
			Thread.currentThread().interrupt();
		}
		synchronized (this) {
			return statement.apply(this);
		}
	}

	// ---- table access, only from inside a statement (Connection.execute) ----

	public String nextOrderId() {
		return "ord_" + orderSequence.incrementAndGet();
	}

	public void insertOrder(String id, String customerId, String sku, int quantity, long amountCents, String status) {
		orders.put(id, new OrderRow(id, customerId, sku, quantity, amountCents, status));
	}

	public OrderRow order(String id) {
		return orders.get(id);
	}

	/** {@code update inventory set stock = stock - :qty where sku = :sku and stock >= :qty}: rows updated. */
	public int reserveStock(String sku, int quantity) {
		Integer current = stock.get(sku);
		if (current == null || current < quantity) {
			return 0;
		}
		stock.put(sku, current - quantity);
		return 1;
	}

	public void releaseStock(String sku, int quantity) {
		stock.merge(sku, quantity, Integer::sum);
	}

	// ---- for setting up data and for ops dashboards ----

	public synchronized void seedStock(String sku, int quantity) {
		stock.put(sku, quantity);
	}

	public synchronized Integer stockOf(String sku) {
		return stock.get(sku);
	}

	public synchronized Map<String, OrderRow> ordersSnapshot() {
		return Map.copyOf(orders);
	}

	public int statements() {
		return statements.get();
	}

}
