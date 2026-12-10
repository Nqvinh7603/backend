package com.shop.admin.orders;

import com.shop.OrderServiceApplication;

/**
 * GET /api/orders?page=&size= for the back-office orders screen. {@code page} defaults to 0, {@code size} to
 * {@link OrderServiceApplication#DEFAULT_PAGE_SIZE}; size outside 1..{@link OrderServiceApplication#MAX_PAGE_SIZE}
 * → 400 (Spring's PageableHandlerMethodArgumentResolver would clamp it; the admin UI wants the error).
 */
public class AdminOrderController {

	public record HttpResponse(int status, OrderPageDto body, String error) {
	}

	private final AdminOrderService service;

	public AdminOrderController(AdminOrderService service) {
		this.service = service;
	}

	public HttpResponse list(Integer page, Integer size) {
		int p = page == null ? 0 : page;
		int s = size == null ? OrderServiceApplication.DEFAULT_PAGE_SIZE : size;
		if (p < 0 || s < 1 || s > OrderServiceApplication.MAX_PAGE_SIZE) {
			return new HttpResponse(400, null, "page must be >= 0 and size between 1 and " + OrderServiceApplication.MAX_PAGE_SIZE);
		}
		return new HttpResponse(200, service.listOrders(p, s), null);
	}

}
