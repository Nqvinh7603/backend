package com.shop.pricing.engine;

import com.shop.pricing.customer.Segment;
import java.time.Instant;
import java.util.List;

/**
 * A price quote from price-engine: the final price of one SKU in one currency for one promo segment, with the rule
 * breakdown the storefront shows ("You save 7%") and that support uses to explain a price. Immutable; it carries no
 * customer data. About 1.5 KB of heap per quote (8 breakdown lines with their text).
 */
public record PriceQuote(String quoteId, String sku, String currency, Segment segment, long listPriceMinor,
		long finalPriceMinor, List<PriceQuote.Line> lines, String engineVersion, Instant computedAt) {

	/** One step of the price computation, amounts in minor units of the currency (VND has none). */
	public record Line(String code, String description, long amountMinor) {
	}

}
