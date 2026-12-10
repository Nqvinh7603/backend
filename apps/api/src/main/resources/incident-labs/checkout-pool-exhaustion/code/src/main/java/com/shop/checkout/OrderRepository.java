package com.shop.checkout;

import com.shop.infra.db.Database;
import com.shop.infra.tx.TransactionTemplate;

/** Table {@code orders}. Every method must run inside a transaction (it uses the connection bound to the thread). */
public class OrderRepository {

	public enum Status {

		PENDING_PAYMENT, PAID, PAYMENT_FAILED

	}

	public record Order(String id, String customerId, String sku, int quantity, long amountCents, Status status,
			String paymentReference) {
	}

	public Order insertPending(String customerId, String sku, int quantity, long amountCents) {
		return TransactionTemplate.currentConnection()
			.execute("insert into orders (id, customer_id, sku, quantity, amount_cents, status) values (?, ?, ?, ?, ?, 'PENDING_PAYMENT')",
					db -> {
						String id = db.nextOrderId();
						db.insertOrder(id, customerId, sku, quantity, amountCents, Status.PENDING_PAYMENT.name());
						return new Order(id, customerId, sku, quantity, amountCents, Status.PENDING_PAYMENT, null);
					});
	}

	public void markPaid(String orderId, String paymentReference) {
		TransactionTemplate.currentConnection()
			.execute("update orders set status = 'PAID', payment_reference = ? where id = ?", db -> {
				Database.OrderRow row = db.order(orderId);
				row.status = Status.PAID.name();
				row.paymentReference = paymentReference;
				return null;
			});
	}

	public void markPaymentFailed(String orderId) {
		TransactionTemplate.currentConnection()
			.execute("update orders set status = 'PAYMENT_FAILED' where id = ?", db -> {
				db.order(orderId).status = Status.PAYMENT_FAILED.name();
				return null;
			});
	}

}
