package com.pay.payment;

import com.pay.infra.acquirer.AcquirerClient;
import com.pay.infra.acquirer.AcquirerClientException;
import com.pay.infra.retry.RetryTemplate;

/**
 * Fake fix: stable key but retries removed ("no retry, no duplicate"). A timeout now ends the call with 504: money
 * taken but the order stays PENDING_PAYMENT, and lost requests never become sales.
 */
public class PaymentService {

	private final OrderRepository orders;

	private final AcquirerClient acquirer;

	public PaymentService(OrderRepository orders, AcquirerClient acquirer, RetryTemplate retry) {
		this.orders = orders;
		this.acquirer = acquirer;
	}

	public OrderRepository.Order pay(String orderId) {
		OrderRepository.Order order = orders.find(orderId);
		if (order.status() != OrderRepository.Status.PENDING_PAYMENT) {
			return order;
		}
		try {
			AcquirerClient.Charge charge = acquirer.charge(new AcquirerClient.ChargeRequest("pay-" + order.id(),
					order.id(), order.cardToken(), order.amount(), order.currency()));
			orders.markPaid(order.id(), charge.id());
		}
		catch (AcquirerClientException e) {
			orders.markPaymentFailed(order.id(), e.code());
		}
		return orders.find(order.id());
	}

}
