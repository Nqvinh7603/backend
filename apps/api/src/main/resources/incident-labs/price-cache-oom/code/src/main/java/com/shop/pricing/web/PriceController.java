package com.shop.pricing.web;

import com.shop.pricing.PriceService;
import com.shop.pricing.engine.PriceQuote;
import java.util.Set;

/**
 * GET /api/prices/{sku}?currency=VND, called by the product page, the cart and checkout (about 2 000 requests/s over
 * 6 pods). The customer id comes from the JWT; it is null for anonymous visitors.
 */
public class PriceController {

	private static final Set<String> CURRENCIES = Set.of("VND", "USD", "SGD");

	public record HttpResponse(int status, PriceQuote body, String error) {
	}

	private final PriceService prices;

	public PriceController(PriceService prices) {
		this.prices = prices;
	}

	public HttpResponse get(String sku, String currency, String customerId) {
		if (!CURRENCIES.contains(currency)) {
			return new HttpResponse(400, null, "Unsupported currency " + currency);
		}
		try {
			return new HttpResponse(200, prices.quote(sku, currency, customerId), null);
		}
		catch (RuntimeException e) {
			return new HttpResponse(500, null, e.toString());
		}
	}

}
