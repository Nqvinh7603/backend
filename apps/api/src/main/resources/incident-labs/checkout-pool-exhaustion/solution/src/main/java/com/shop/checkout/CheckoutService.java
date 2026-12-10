package com.shop.checkout;

import com.shop.infra.payment.PaymentClient;
import com.shop.infra.tx.TransactionTemplate;

/**
 * Checkout: reserve stock, create the order, charge the card, record the outcome.
 * Contract (the mobile app relies on it): when {@link #checkout} returns, the order is final, either PAID or
 * PAYMENT_FAILED, and stock of a failed payment is back on the shelf. Out of stock: {@link OutOfStockException},
 * nothing created, nobody charged.
 *
 * Fix (INC-2311): the provider call is network I/O with a 2 s SLA, so it must never run while a pooled connection is
 * borrowed. Two short transactions around it: (1) reserve + PENDING_PAYMENT, (2) record the outcome. A crash between
 * them leaves a PENDING_PAYMENT order, which the reconciliation job settles from the provider's records.
 */
public class CheckoutService {

	public static class OutOfStockException extends RuntimeException {

		public OutOfStockException(String sku) {
			super("Out of stock: " + sku);
		}

	}

	private final TransactionTemplate tx;

	private final OrderRepository orders;

	private final InventoryRepository inventory;

	private final PaymentClient payments;

	public CheckoutService(TransactionTemplate tx, OrderRepository orders, InventoryRepository inventory,
			PaymentClient payments) {
		this.tx = tx;
		this.orders = orders;
		this.inventory = inventory;
		this.payments = payments;
	}

	public OrderRepository.Order checkout(String customerId, String sku, int quantity, long unitPriceCents) {
		// Transaction 1 (a few ms): take the stock and record the intent.
		OrderRepository.Order order = tx.execute(() -> {
			if (!inventory.reserve(sku, quantity)) {
				throw new OutOfStockException(sku);
			}
			return orders.insertPending(customerId, sku, quantity, unitPriceCents * quantity);
		});

		// No connection borrowed while we wait for the provider.
		PaymentClient.PaymentResult payment = payments.charge(order.id(), customerId, order.amountCents());

		// Transaction 2 (a few ms): record the outcome.
		return tx.execute(() -> {
			if (payment.approved()) {
				orders.markPaid(order.id(), payment.reference());
				return withStatus(order, OrderRepository.Status.PAID, payment.reference());
			}
			inventory.release(sku, quantity);
			orders.markPaymentFailed(order.id());
			return withStatus(order, OrderRepository.Status.PAYMENT_FAILED, null);
		});
	}

	private static OrderRepository.Order withStatus(OrderRepository.Order order, OrderRepository.Status status,
			String reference) {
		return new OrderRepository.Order(order.id(), order.customerId(), order.sku(), order.quantity(),
				order.amountCents(), status, reference);
	}

}
