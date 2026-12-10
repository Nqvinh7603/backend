package com.shop;

import com.shop.checkout.CheckoutController;
import com.shop.checkout.CheckoutService;
import com.shop.checkout.InventoryRepository;
import com.shop.checkout.OrderRepository;
import com.shop.infra.db.ConnectionPool;
import com.shop.infra.db.Database;
import com.shop.infra.payment.PaymentClient;
import com.shop.infra.tx.TransactionTemplate;

/**
 * Wiring of checkout-service, as Spring would do it from application.yml:
 *
 * <pre>
 * spring.datasource.hikari:
 *   pool-name: HikariPool-1
 *   maximum-pool-size: 10        # shared by 200 Tomcat threads; sized by the DBA for 6 pods x 10 = 60 of 100 slots
 *   connection-timeout: 1000     # fail fast: a checkout must answer within 2 s
 * </pre>
 * Read-only: pool size and timeouts are owned by ops, not by this fix.
 */
public final class CheckoutApplication {

	public static final int MAXIMUM_POOL_SIZE = 10;

	public static final long CONNECTION_TIMEOUT_MS = 1000;

	public record Running(Database database, ConnectionPool pool, CheckoutController controller) {
	}

	private CheckoutApplication() {
	}

	public static Running start(PaymentClient payments) {
		Database database = new Database();
		ConnectionPool pool = new ConnectionPool("HikariPool-1", MAXIMUM_POOL_SIZE, CONNECTION_TIMEOUT_MS, database);
		database.attach(pool);
		TransactionTemplate tx = new TransactionTemplate(pool);
		CheckoutService checkout = new CheckoutService(tx, new OrderRepository(), new InventoryRepository(), payments);
		return new Running(database, pool, new CheckoutController(checkout));
	}

}
