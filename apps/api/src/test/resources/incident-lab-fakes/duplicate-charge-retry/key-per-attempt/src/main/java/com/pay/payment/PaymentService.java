package com.pay.payment;

import com.pay.infra.acquirer.AcquirerClient;
import com.pay.infra.acquirer.AcquirerClientException;
import com.pay.infra.retry.RetryTemplate;

/** Fake fix: a deterministic key, but still one per attempt ("ord_1-1", "ord_1-2"...), so a retry is a new charge. */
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
		try {
			AcquirerClient.Charge charge = retry.execute("charge for order " + order.id(),
					attempt -> acquirer.charge(chargeRequest(order, order.id() + "-" + attempt)));
			orders.markPaid(order.id(), charge.id());
		}
		catch (AcquirerClientException e) {
			orders.markPaymentFailed(order.id(), e.code());
		}
		return orders.find(order.id());
	}

	private static AcquirerClient.ChargeRequest chargeRequest(OrderRepository.Order order, String idempotencyKey) {
		return new AcquirerClient.ChargeRequest(idempotencyKey, order.id(), order.cardToken(), order.amount(),
				order.currency());
	}

}
