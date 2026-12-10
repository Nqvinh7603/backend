package com.shop.pricing;

import com.shop.pricing.customer.CustomerDirectory;
import com.shop.pricing.customer.Segment;
import com.shop.pricing.engine.PriceEngineClient;
import com.shop.pricing.engine.PriceQuote;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Price quotes for the storefront. A quote comes from price-engine (~25 ms, expensive there), so quotes are cached
 * for {@code pricing.quote-cache.ttl}: a list price change must be visible to customers within that time.
 * <p>
 * v2.14.0 (PROMO-482): prices now depend on the customer's promo segment.
 */
public class PriceService {

	/** PROMO-482: customerId is part of the key so that one customer's promo price is never served to another. */
	record PriceKey(String sku, String currency, String customerId) {
	}

	record CachedQuote(PriceQuote quote, Instant expiresAt) {

		boolean isFresh(Instant now) {
			return now.isBefore(expiresAt);
		}

	}

	private final Map<PriceKey, CachedQuote> cache = new ConcurrentHashMap<>();

	private volatile Instant lastSweep = Instant.EPOCH;

	private final PriceEngineClient engine;

	private final CustomerDirectory customers;

	private final Clock clock;

	private final Duration ttl;

	public PriceService(PriceEngineClient engine, CustomerDirectory customers, Clock clock, Duration ttl) {
		this.engine = engine;
		this.customers = customers;
		this.clock = clock;
		this.ttl = ttl;
	}

	public PriceQuote quote(String sku, String currency, String customerId) {
		Segment segment = customers.segmentOf(customerId);
		PriceKey key = new PriceKey(sku, currency, customerId);
		Instant now = clock.instant();
		CachedQuote cached = cache.get(key);
		if (cached != null && cached.isFresh(now)) {
			return cached.quote();
		}
		PriceQuote quote = engine.quote(sku, currency, segment);
		cache.put(key, new CachedQuote(quote, now.plus(ttl)));
		// Expired quotes were never removed: sweep them every 10 s.
		if (now.isAfter(lastSweep.plusSeconds(10))) {
			lastSweep = now;
			cache.values().removeIf(c -> !c.isFresh(now));
		}
		return quote;
	}

	/** Exported as the gauge pricing_quote_cache_entries. */
	public int cachedQuotes() {
		return cache.size();
	}

}
