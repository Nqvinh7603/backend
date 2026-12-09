package com.pay.payment;

import com.pay.infra.acquirer.AcquirerClient;
import com.pay.infra.acquirer.AcquirerClientException;
import com.pay.infra.acquirer.AcquirerServerException;
import com.pay.infra.acquirer.AcquirerTimeoutException;
import com.pay.infra.retry.RetryTemplate;
import java.util.UUID;

/**
 * Fake fix: "a timeout is a failure": one attempt, and a timeout or 5xx marks the order PAYMENT_FAILED. Nobody is
 * charged twice, but a timeout after the capture leaves the customer charged for a FAILED order, and lost requests
 * are lost sales.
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
			AcquirerClient.Charge charge = acquirer.charge(new AcquirerClient.ChargeRequest(
					UUID.randomUUID().toString(), order.id(), order.cardToken(), order.amount(), order.currency()));
			orders.markPaid(order.id(), charge.id());
		}
		catch (AcquirerClientException e) {
			orders.markPaymentFailed(order.id(), e.code());
		}
		catch (AcquirerTimeoutException | AcquirerServerException e) {
			orders.markPaymentFailed(order.id(), "acquirer_unavailable");
		}
		return orders.find(order.id());
	}

}
