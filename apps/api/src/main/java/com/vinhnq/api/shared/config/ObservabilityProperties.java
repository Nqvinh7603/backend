package com.vinhnq.api.shared.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * @param metricsToken bearer token for /api/actuator/prometheus from outside the host (METRICS_TOKEN); blank means
 *     only direct, unproxied requests from loopback or the private (docker) network may scrape
 * @param docsPublic expose /api/docs without sign-in (API_DOCS_PUBLIC; local development only)
 */
@ConfigurationProperties("app.observability")
public record ObservabilityProperties(String metricsToken, boolean docsPublic) {

	public boolean hasMetricsToken() {
		return metricsToken != null && !metricsToken.isBlank();
	}

}
