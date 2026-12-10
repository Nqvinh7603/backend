package com.shop.orders.repository;

import com.shop.infra.db.Database;
import com.shop.orders.domain.OrderItem;
import java.util.Collection;
import java.util.List;
import java.util.Map;

/** Spring Data {@code JpaRepository<OrderItem, Long>}. Every method is one SQL statement. */
public class OrderItemRepository {

	private final Database database;

	public OrderItemRepository(Database database) {
		this.database = database;
	}

	/** {@code where order_id = ?}: what loading the LAZY {@code Order.items} runs. */
	public List<OrderItem> findByOrderId(long orderId) {
		return database.selectItemsByOrderId(orderId).stream().map(OrderItemRepository::toEntity).toList();
	}

	/** {@code where order_id in (...)}: the items of many orders in one statement. */
	public List<OrderItem> findByOrderIdIn(Collection<Long> orderIds) {
		if (orderIds.isEmpty()) {
			return List.of();
		}
		return database.selectItemsByOrderIds(orderIds).stream().map(OrderItemRepository::toEntity).toList();
	}

	/**
	 * Projection query, one statement:
	 * {@code select oi.order.id, count(oi) from OrderItem oi where oi.order.id in :ids group by oi.order.id}.
	 * Orders without items are absent from the map.
	 */
	public Map<Long, Integer> countByOrderIdIn(Collection<Long> orderIds) {
		if (orderIds.isEmpty()) {
			return Map.of();
		}
		return database.countItemsByOrderIds(orderIds);
	}

	static OrderItem toEntity(Database.ItemRow row) {
		return new OrderItem(row.id(), row.orderId(), row.sku(), row.quantity(), row.unitPriceCents());
	}

}
