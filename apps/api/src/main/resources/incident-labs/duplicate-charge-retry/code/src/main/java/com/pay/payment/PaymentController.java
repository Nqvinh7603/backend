package com.pay.payment;

import com.pay.infra.acquirer.AcquirerServerException;
import com.pay.infra.acquirer.AcquirerTimeoutException;
import java.util.NoSuchElementException;

/**
 * POST /api/payments {"orderId": "..."}, called by order-service once the customer confirms the order.
 * 200 PAID; 402 card declined; 404 unknown order; 504 the acquirer did not answer in time after all retries;
 * 502 the acquirer kept failing with 5xx. order-service treats 502/504 as "unknown outcome" and calls again once,
 * with the same orderId, after 1 s (its Resilience4j retry). The customer's app may also resubmit.
 */
public class PaymentController {

	public record HttpResponse(int status, OrderRepository.Order order, String error) {
	}

	private final PaymentService payments;

	public PaymentController(PaymentService payments) {
		this.payments = payments;
	}

	public HttpResponse post(String orderId) {
		try {
			OrderRepository.Order order = payments.pay(orderId);
			return new HttpResponse(order.status() == OrderRepository.Status.PAID ? 200 : 402, order, null);
		}
		catch (NoSuchElementException e) {
			return new HttpResponse(404, null, e.getMessage());
		}
		catch (AcquirerTimeoutException e) {
			return new HttpResponse(504, null, e.getMessage());
		}
		catch (AcquirerServerException e) {
			return new HttpResponse(502, null, e.getMessage());
		}
	}

}
