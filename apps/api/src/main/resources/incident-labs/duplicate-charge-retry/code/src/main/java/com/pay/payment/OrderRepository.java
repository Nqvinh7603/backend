package com.pay.payment;

import java.util.Map;
import java.util.NoSuchElementException;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicLong;

/**
 * Lab runtime: an in-memory stand-in for the {@code payment_orders} table (a Spring Data JPA repository in
 * production; the sandbox has no database). order-service creates the row in PENDING_PAYMENT before it calls
 * POST /api/payments. Read-only.
 */
public class OrderRepository {

	public enum Status {

		PENDING_PAYMENT, PAID, PAYMENT_FAILED

	}

	/** One row. {@code amount} is in the currency's minor unit (VND has none, so it is plain dong). */
	public record Order(String id, String customerId, String cardToken, long amount, String currency, Status status,
			String chargeId, String failureCode) {
	}

	private final Map<String, Order> rows = new ConcurrentHashMap<>();

	private final AtomicLong sequence = new AtomicLong(7_730_000);

	/** What order-service does when the customer confirms: a new order waiting for payment. */
	public Order create(String customerId, String cardToken, long amount, String currency) {
		Order order = new Order("ord_" + sequence.incrementAndGet(), customerId, cardToken, amount, currency,
				Status.PENDING_PAYMENT, null, null);
		rows.put(order.id(), order);
		return order;
	}

	public Order find(String orderId) {
		Order order = rows.get(orderId);
		if (order == null) {
			throw new NoSuchElementException("No order " + orderId);
		}
		return order;
	}

	/** {@code update payment_orders set status = 'PAID', charge_id = ? where id = ?} */
	public void markPaid(String orderId, String chargeId) {
		rows.computeIfPresent(orderId, (id, o) -> new Order(id, o.customerId(), o.cardToken(), o.amount(),
				o.currency(), Status.PAID, chargeId, null));
	}

	/** {@code update payment_orders set status = 'PAYMENT_FAILED', failure_code = ? where id = ?} */
	public void markPaymentFailed(String orderId, String failureCode) {
		rows.computeIfPresent(orderId, (id, o) -> new Order(id, o.customerId(), o.cardToken(), o.amount(),
				o.currency(), Status.PAYMENT_FAILED, null, failureCode));
	}

	public Map<String, Order> snapshot() {
		return Map.copyOf(rows);
	}

}
