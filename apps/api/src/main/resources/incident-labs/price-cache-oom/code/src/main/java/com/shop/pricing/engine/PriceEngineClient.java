package com.shop.pricing.engine;

import com.shop.pricing.customer.Segment;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicLong;

/**
 * Lab runtime: stand-in for the price-engine HTTP client (POST http://price-engine:8080/v1/quote), the sandbox has no
 * network. Same contract as the real service: a quote depends only on (sku, currency, segment) and on the list price
 * currently published for (sku, currency). Merchandising can publish a new list price at any time; the engine
 * answers with it at once. Each call costs ~25 ms and a lot of CPU on price-engine (rule evaluation), so callers
 * cache quotes. Read-only.
 */
public class PriceEngineClient {

	public static final String ENGINE_VERSION = "price-engine/4.12.3 rules@2026-12-01T09:00Z";

	private final long catalogSeed;

	private final Map<String, Long> published = new ConcurrentHashMap<>();

	private final AtomicLong calls = new AtomicLong();

	public PriceEngineClient(long catalogSeed) {
		this.catalogSeed = catalogSeed;
	}

	public PriceQuote quote(String sku, String currency, Segment segment) {
		long call = calls.incrementAndGet();
		long list = listPrice(sku, currency);
		long segmentDiscount = list * segment.discountPercent() / 100;
		long promo = segment == Segment.GOLD || segment == Segment.STAFF ? (list - segmentDiscount) / 50 : 0;
		long net = list - segmentDiscount - promo;
		long vat = net * 8 / 108;
		long rounding = "VND".equals(currency) ? -(net % 1000) : -(net % 10);
		List<PriceQuote.Line> lines = new ArrayList<>(8);
		lines.add(new PriceQuote.Line("LIST", "List price of " + sku + " in " + currency + ", price book PB-2026-12 rev 7",
				list));
		lines.add(new PriceQuote.Line("SEGMENT", "Loyalty segment " + segment + ": -" + segment.discountPercent()
				+ "% on list price (rule r-2210, " + sku + ")", -segmentDiscount));
		lines.add(new PriceQuote.Line("PROMO", "PROMO-482 winter campaign for " + segment
				+ " customers, 2% extra, not stackable with vouchers", -promo));
		lines.add(new PriceQuote.Line("SHIPPING", "Shipping subsidy for " + sku + ": none, zone HCM-1 standard rates apply",
				0));
		lines.add(new PriceQuote.Line("VAT", "VAT 8% included in price (" + currency + " " + vat + "), decree 180/2024", 0));
		lines.add(new PriceQuote.Line("ROUNDING", "Rounded down to the " + currency + " price point grid for " + sku,
				rounding));
		lines.add(new PriceQuote.Line("FX", "FX source SBV central rate fixed 2026-12-03T00:00Z for " + currency + " quotes",
				0));
		lines.add(new PriceQuote.Line("TRACE", "Rule trace r-1042 > r-2210 > r-3307 > r-5120, eval #" + call + " ("
				+ ENGINE_VERSION + ")", 0));
		return new PriceQuote("q_" + Long.toHexString(mix(catalogSeed + call)), sku, currency, segment, list,
				net + rounding, List.copyOf(lines), ENGINE_VERSION, Instant.now());
	}

	/** Merchandising publishes a new list price; quotes computed from now on use it. */
	public void publishListPrice(String sku, String currency, long minorUnits) {
		published.put(sku + "|" + currency, minorUnits);
	}

	/** Remote calls made so far (exported as price_engine_client_requests_total). */
	public long calls() {
		return calls.get();
	}

	private long listPrice(String sku, String currency) {
		Long override = published.get(sku + "|" + currency);
		if (override != null) {
			return override;
		}
		long h = mix(catalogSeed ^ (sku.hashCode() * 31L + currency.hashCode()));
		return "VND".equals(currency) ? 49_000 + Math.floorMod(h, 4_950_000L) : 199 + Math.floorMod(h, 19_800L);
	}

	private static long mix(long z) {
		z = (z ^ (z >>> 30)) * 0xbf58476d1ce4e5b9L;
		z = (z ^ (z >>> 27)) * 0x94d049bb133111ebL;
		return z ^ (z >>> 31);
	}

}
