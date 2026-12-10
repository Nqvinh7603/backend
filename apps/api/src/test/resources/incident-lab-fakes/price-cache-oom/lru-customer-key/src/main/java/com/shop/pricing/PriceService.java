package com.shop.pricing;

import com.shop.pricing.customer.CustomerDirectory;
import com.shop.pricing.customer.Segment;
import com.shop.pricing.engine.PriceEngineClient;
import com.shop.pricing.engine.PriceQuote;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Price quotes for the storefront. A quote comes from price-engine (~25 ms, expensive there), so quotes are cached
 * for {@code pricing.quote-cache.ttl}: a list price change must be visible to customers within that time.
 * <p>
 * v2.14.1: a quote depends on (sku, currency, segment) only, so that is the key (4 segments, not 2.1 M customers),
 * and the cache is bounded: least recently used quotes are evicted past {@link #MAX_ENTRIES}.
 */
public class PriceService {

	/** ~1.7 KB per entry (quote + key + map node): about 17 MB of heap at most. */
	static final int MAX_ENTRIES = 10_000;

	/** What the price depends on, nothing more: the customer only matters through its segment. */
	record PriceKey(String sku, String currency, String customerId) {
	}

	record CachedQuote(PriceQuote quote, Instant expiresAt) {

		boolean isFresh(Instant now) {
			return now.isBefore(expiresAt);
		}

	}

	/** Access-ordered LinkedHashMap = LRU; guarded by its own lock (a get reorders the list, so reads write too). */
	private final Map<PriceKey, CachedQuote> cache = new LinkedHashMap<>(1024, 0.75f, true) {

		@Override
		protected boolean removeEldestEntry(Map.Entry<PriceKey, CachedQuote> eldest) {
			return size() > MAX_ENTRIES;
		}

	};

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
		CachedQuote cached;
		synchronized (cache) {
			cached = cache.get(key);
		}
		if (cached != null && cached.isFresh(now)) {
			return cached.quote();
		}
		// The remote call runs outside the lock; two concurrent misses on one key cost two calls, which is fine.
		PriceQuote quote = engine.quote(sku, currency, segment);
		synchronized (cache) {
			cache.put(key, new CachedQuote(quote, now.plus(ttl)));
		}
		return quote;
	}

	/** Exported as the gauge pricing_quote_cache_entries. */
	public int cachedQuotes() {
		synchronized (cache) {
			return cache.size();
		}
	}

}
