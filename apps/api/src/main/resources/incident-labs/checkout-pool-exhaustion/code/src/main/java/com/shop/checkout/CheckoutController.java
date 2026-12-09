package com.shop.checkout;

import com.shop.infra.db.ConnectionTimeoutException;

/**
 * POST /api/checkout. 200 with the final order; 402 when the card was declined; 409 out of stock; 503 when the
 * service could not get a database connection in time (what the load balancer counts as an error).
 */
public class CheckoutController {

	public record CheckoutRequest(String customerId, String sku, int quantity, long unitPriceCents) {
	}

	public record HttpResponse(int status, OrderRepository.Order order, String error) {
	}

	private final CheckoutService checkout;

	public CheckoutController(CheckoutService checkout) {
		this.checkout = checkout;
	}

	public HttpResponse post(CheckoutRequest request) {
		try {
			OrderRepository.Order order = checkout.checkout(request.customerId(), request.sku(), request.quantity(),
					request.unitPriceCents());
			return new HttpResponse(order.status() == OrderRepository.Status.PAID ? 200 : 402, order, null);
		}
		catch (CheckoutService.OutOfStockException e) {
			return new HttpResponse(409, null, e.getMessage());
		}
		catch (ConnectionTimeoutException e) {
			return new HttpResponse(503, null, e.getMessage());
		}
	}

}
