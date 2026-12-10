package com.shop.orders.domain;

/** JPA entity {@code order_items} (one line of an order). */
public class OrderItem {

	private final long id;

	private final long orderId;

	private final String sku;

	private final int quantity;

	private final long unitPriceCents;

	public OrderItem(long id, long orderId, String sku, int quantity, long unitPriceCents) {
		this.id = id;
		this.orderId = orderId;
		this.sku = sku;
		this.quantity = quantity;
		this.unitPriceCents = unitPriceCents;
	}

	public long getId() {
		return id;
	}

	/** The foreign key column {@code order_id}. */
	public long getOrderId() {
		return orderId;
	}

	public String getSku() {
		return sku;
	}

	public int getQuantity() {
		return quantity;
	}

	public long getUnitPriceCents() {
		return unitPriceCents;
	}

}
