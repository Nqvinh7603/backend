package com.pay.payment;

import com.pay.infra.acquirer.AcquirerClient;
import com.pay.infra.acquirer.AcquirerClientException;
import com.pay.infra.retry.RetryTemplate;
import java.util.UUID;

/**
 * Takes the money for an order that order-service created in PENDING_PAYMENT.
 * Contract: {@link #pay} returns the order PAID or PAYMENT_FAILED (4xx from the acquirer, e.g. card declined), or
 * throws the acquirer's timeout / 5xx exception when there was still no answer after the retry policy (the
 * controller turns that into 504 / 502 and the order stays PENDING_PAYMENT). {@link #pay} may run more than once for
 * the same order: order-service calls again after a 502/504, and the customer's app can resubmit.
 * Whatever happens, a customer is charged at most once per order.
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
			// Already settled (double submit from the app): nothing to charge.
			return order;
		}
		try {
			AcquirerClient.Charge charge = retry.execute("charge for order " + order.id(),
					attempt -> acquirer.charge(chargeRequest(order)));
			orders.markPaid(order.id(), charge.id());
		}
		catch (AcquirerClientException e) {
			// 4xx (declined, expired card...): final, the retry policy never retries it.
			orders.markPaymentFailed(order.id(), e.code());
		}
		return orders.find(order.id());
	}

	private static AcquirerClient.ChargeRequest chargeRequest(OrderRepository.Order order) {
		// The acquirer requires an Idempotency-Key header on every POST /v1/charges (API version 2024-06).
		String idempotencyKey = UUID.randomUUID().toString();
		return new AcquirerClient.ChargeRequest(idempotencyKey, order.id(), order.cardToken(), order.amount(),
				order.currency());
	}

}
