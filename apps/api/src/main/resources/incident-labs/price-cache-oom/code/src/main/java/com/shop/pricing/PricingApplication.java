package com.shop.pricing;

import com.shop.pricing.customer.CustomerDirectory;
import com.shop.pricing.engine.PriceEngineClient;
import com.shop.pricing.web.PriceController;
import java.time.Clock;
import java.time.Duration;

/**
 * Wiring of pricing-service, as Spring does it from application.yml:
 *
 * <pre>
 * pricing:
 *   quote-cache:
 *     ttl: 60s      # product owner: a list price change must reach customers within 60 s
 * </pre>
 * Deployment (owned by platform): 6 pods, memory limit 2Gi, JAVA_TOOL_OPTIONS "-XX:MaxRAMPercentage=75.0
 * -XX:+UseG1GC -XX:+HeapDumpOnOutOfMemoryError -XX:HeapDumpPath=/dumps -XX:+ExitOnOutOfMemoryError" (heap 1536 MB).
 * Catalog: 48 000 SKUs sold in VND, USD and SGD; 2.1 M customer accounts.
 * Read-only: the TTL and the JVM settings are not part of this fix.
 */
public final class PricingApplication {

	public static final Duration QUOTE_TTL = Duration.ofSeconds(60);

	public record Running(PriceEngineClient engine, CustomerDirectory customers, PriceController controller) {
	}

	private PricingApplication() {
	}

	public static Running start(PriceEngineClient engine, CustomerDirectory customers, Clock clock) {
		PriceService prices = new PriceService(engine, customers, clock, QUOTE_TTL);
		return new Running(engine, customers, new PriceController(prices));
	}

}
