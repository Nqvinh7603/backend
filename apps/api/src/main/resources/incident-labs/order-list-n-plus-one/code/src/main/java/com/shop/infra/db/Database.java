package com.shop.infra.db;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicLong;
import java.util.function.Supplier;

/**
 * Lab runtime: an in-memory stand-in for the orders Postgres database (tables {@code customers}, {@code orders},
 * {@code order_items}); the sandbox has no network, so there is no real Postgres. Each public SELECT method is ONE
 * SQL statement, with the SQL Hibernate 6 would send: it costs {@link #ROUND_TRIP_MS} (network round trip + execution,
 * like on the real network) and is counted, together with the rows it returns to the application, the same numbers
 * Hibernate's {@code generate_statistics} and pg_stat_statements report. Read-only.
 */
public class Database {

	public static final long ROUND_TRIP_MS = 2;

	public record CustomerRow(long id, String name, String email, String company) {
	}

	public record OrderRow(long id, long customerId, Instant createdAt, String status, long totalCents) {
	}

	public record ItemRow(long id, long orderId, String sku, int quantity, long unitPriceCents) {
	}

	/** One row of {@code orders join customers}. */
	public record OrderCustomerRow(OrderRow order, CustomerRow customer) {
	}

	private static final Comparator<OrderRow> NEWEST_FIRST = Comparator.comparing(OrderRow::createdAt)
		.thenComparingLong(OrderRow::id)
		.reversed();

	private final Map<Long, CustomerRow> customers = new HashMap<>();

	private final List<OrderRow> orders = new ArrayList<>();

	private final Map<Long, List<ItemRow>> itemsByOrder = new HashMap<>();

	private boolean ordersSorted = true;

	private final AtomicLong statements = new AtomicLong();

	private final AtomicLong rowsFetched = new AtomicLong();

	private final Map<String, Integer> statementsBySql = new ConcurrentHashMap<>();

	// ---- SELECT statements (one round trip each) ----

	/** {@code ... order by created_at desc, id desc offset ? rows fetch first ? rows only} */
	public List<OrderRow> selectOrderPage(long offset, int limit) {
		return statement("select o1_0.id,o1_0.created_at,o1_0.customer_id,o1_0.status,o1_0.total_cents from orders o1_0 order by o1_0.created_at desc,o1_0.id desc offset ? rows fetch first ? rows only",
				() -> List.copyOf(sortedOrders().subList((int) Math.min(offset, orders.size()),
						(int) Math.min(offset + limit, orders.size()))));
	}

	/** Same page, customers joined in the same statement (JOIN FETCH / @EntityGraph). */
	public List<OrderCustomerRow> selectOrderPageJoinCustomer(long offset, int limit) {
		return statement("select o1_0.id,o1_0.created_at,c1_0.id,c1_0.company,c1_0.email,c1_0.name,o1_0.status,o1_0.total_cents from orders o1_0 join customers c1_0 on c1_0.id=o1_0.customer_id order by o1_0.created_at desc,o1_0.id desc offset ? rows fetch first ? rows only",
				() -> sortedOrders().subList((int) Math.min(offset, orders.size()), (int) Math.min(offset + limit, orders.size()))
					.stream()
					.map(o -> new OrderCustomerRow(o, customers.get(o.customerId())))
					.toList());
	}

	public long countOrders() {
		return statement("select count(o1_0.id) from orders o1_0", () -> List.of((long) orders.size())).get(0);
	}

	public Optional<CustomerRow> selectCustomer(long id) {
		return statement("select c1_0.id,c1_0.company,c1_0.email,c1_0.name from customers c1_0 where c1_0.id=?",
				() -> customers.containsKey(id) ? List.of(customers.get(id)) : List.<CustomerRow>of())
			.stream()
			.findFirst();
	}

	public List<CustomerRow> selectCustomersByIds(Collection<Long> ids) {
		return statement("select c1_0.id,c1_0.company,c1_0.email,c1_0.name from customers c1_0 where c1_0.id in (?,?,…)",
				() -> ids.stream().distinct().filter(customers::containsKey).map(customers::get).toList());
	}

	public List<CustomerRow> selectAllCustomers() {
		return statement("select c1_0.id,c1_0.company,c1_0.email,c1_0.name from customers c1_0",
				() -> List.copyOf(customers.values()));
	}

	public List<ItemRow> selectItemsByOrderId(long orderId) {
		return statement("select i1_0.order_id,i1_0.id,i1_0.quantity,i1_0.sku,i1_0.unit_price_cents from order_items i1_0 where i1_0.order_id=?",
				() -> List.copyOf(itemsByOrder.getOrDefault(orderId, List.of())));
	}

	public List<ItemRow> selectItemsByOrderIds(Collection<Long> orderIds) {
		return statement("select i1_0.order_id,i1_0.id,i1_0.quantity,i1_0.sku,i1_0.unit_price_cents from order_items i1_0 where i1_0.order_id in (?,?,…)",
				() -> orderIds.stream().distinct().flatMap(id -> itemsByOrder.getOrDefault(id, List.of()).stream()).toList());
	}

	/** {@code group by order_id}: one row per order that has items (orders without items are absent). */
	public Map<Long, Integer> countItemsByOrderIds(Collection<Long> orderIds) {
		List<Map.Entry<Long, Integer>> rows = statement("select i1_0.order_id,count(i1_0.id) from order_items i1_0 where i1_0.order_id in (?,?,…) group by i1_0.order_id",
				() -> orderIds.stream()
					.distinct()
					.filter(id -> !itemsByOrder.getOrDefault(id, List.of()).isEmpty())
					.map(id -> Map.entry(id, itemsByOrder.get(id).size()))
					.toList());
		Map<Long, Integer> counts = new LinkedHashMap<>();
		rows.forEach(e -> counts.put(e.getKey(), e.getValue()));
		return counts;
	}

	private <T> List<T> statement(String sql, Supplier<List<T>> query) {
		statements.incrementAndGet();
		statementsBySql.merge(sql, 1, Integer::sum);
		try {
			Thread.sleep(ROUND_TRIP_MS);
		}
		catch (InterruptedException e) {
			Thread.currentThread().interrupt();
		}
		List<T> rows;
		synchronized (this) {
			rows = query.get();
		}
		rowsFetched.addAndGet(rows.size());
		return rows;
	}

	private List<OrderRow> sortedOrders() {
		if (!ordersSorted) {
			orders.sort(NEWEST_FIRST);
			ordersSorted = true;
		}
		return orders;
	}

	// ---- fixtures: bulk load (like COPY), not part of the request path ----

	public synchronized void insertCustomer(long id, String name, String email, String company) {
		customers.put(id, new CustomerRow(id, name, email, company));
	}

	public synchronized void insertOrder(long id, long customerId, Instant createdAt, String status, long totalCents) {
		orders.add(new OrderRow(id, customerId, createdAt, status, totalCents));
		ordersSorted = false;
	}

	public synchronized void insertItem(long id, long orderId, String sku, int quantity, long unitPriceCents) {
		itemsByOrder.computeIfAbsent(orderId, k -> new ArrayList<>()).add(new ItemRow(id, orderId, sku, quantity, unitPriceCents));
	}

	// ---- what pg_stat_statements / Hibernate statistics would show ----

	public long statements() {
		return statements.get();
	}

	public long rowsFetched() {
		return rowsFetched.get();
	}

	public Map<String, Integer> statementsBySql() {
		return Map.copyOf(statementsBySql);
	}

}
