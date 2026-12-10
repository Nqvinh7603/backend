package com.pay.payment;

import com.pay.infra.acquirer.AcquirerClient;
import com.pay.infra.acquirer.AcquirerClientException;
import com.pay.infra.retry.RetryTemplate;

/**
 * Takes the money for an order that order-service created in PENDING_PAYMENT.
 * Contract: {@link #pay} returns the order PAID or PAYMENT_FAILED (4xx from the acquirer, e.g. card declined), or
 * throws the acquirer's timeout / 5xx exception when there was still no answer after the retry policy (the
 * controller turns that into 504 / 502 and the order stays PENDING_PAYMENT). {@link #pay} may run more than once for
 * the same order: order-service calls again after a 502/504, and the customer's app can resubmit.
 * Whatever happens, a customer is charged at most once per order.
 *
 * Fix (INC-2412): a timeout does not mean "not charged". The Idempotency-Key identifies the payment intent (the
 * order), not the HTTP attempt: it is derived from the order id, so every retry, ours or order-service's, carries the
 * same key and the acquirer replays the first charge instead of taking the money again.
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
		// Built once, outside the retry callback: every attempt sends the very same request and key.
		AcquirerClient.ChargeRequest request = chargeRequest(order);
		try {
			AcquirerClient.Charge charge = retry.execute("charge for order " + order.id(),
					attempt -> acquirer.charge(request));
			orders.markPaid(order.id(), charge.id());
		}
		catch (AcquirerClientException e) {
			// 4xx (declined, expired card...): final, the retry policy never retries it.
			orders.markPaymentFailed(order.id(), e.code());
		}
		return orders.find(order.id());
	}

	private static AcquirerClient.ChargeRequest chargeRequest(OrderRepository.Order order) {
		// One key per payment intent, stable across attempts, calls and pods (the acquirer keeps it 24 h).
		String idempotencyKey = "pay-" + order.id();
		return new AcquirerClient.ChargeRequest(idempotencyKey, order.id(), order.cardToken(), order.amount(),
				order.currency());
	}

}
