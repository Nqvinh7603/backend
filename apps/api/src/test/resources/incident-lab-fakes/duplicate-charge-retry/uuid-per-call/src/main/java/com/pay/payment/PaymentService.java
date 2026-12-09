package com.pay.payment;

import com.pay.infra.acquirer.AcquirerClient;
import com.pay.infra.acquirer.AcquirerClientException;
import com.pay.infra.retry.RetryTemplate;
import java.util.UUID;

/**
 * Fake fix: the random key is hoisted out of the retry callback, so our own retries are safe, but each call of
 * pay() still gets a new key: when order-service calls again after a 504, the order is charged a second time.
 */
public class PaymentService {

	private final OrderRepository orders;

	private final AcquirerClient acquirer;

	private final RetryTemplate retry;

	public PaymentService(OrderRepository orders, AcquirerClient acquirer, RetryTemplate retry) {
		this.orders = orders;
		this.acquirer = acquirer;
		this.retry = retry;
	}

	public OrderRepository.Order pay(String orderId) {
		OrderRepository.Order order = orders.find(orderId);
		if (order.status() != OrderRepository.Status.PENDING_PAYMENT) {
			return order;
		}
		AcquirerClient.ChargeRequest request = new AcquirerClient.ChargeRequest(UUID.randomUUID().toString(),
				order.id(), order.cardToken(), order.amount(), order.currency());
		try {
			AcquirerClient.Charge charge = retry.execute("charge for order " + order.id(),
					attempt -> acquirer.charge(request));
			orders.markPaid(order.id(), charge.id());
		}
		catch (AcquirerClientException e) {
			orders.markPaymentFailed(order.id(), e.code());
		}
		return orders.find(order.id());
	}

}
