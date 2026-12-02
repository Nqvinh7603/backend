package com.vinhnq.api.content.application;

import java.time.Duration;
import java.util.List;
import java.util.Map;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.resilience.annotation.ConcurrencyLimit;
import org.springframework.resilience.annotation.Retryable;
import org.springframework.stereotype.Component;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;

/** {@code POST /zones/{zone}/purge_cache {"files": [...]}} with a scoped API token. */
@Component
class CloudflarePurger implements CdnPurger {

	private final CdnProperties properties;

	private final RestClient client;

	@Autowired
	CloudflarePurger(CdnProperties properties) {
		this(properties, RestClient.builder().requestFactory(timeouts()));
	}

	/** Tests bind a MockRestServiceServer to {@code builder}. */
	CloudflarePurger(CdnProperties properties, RestClient.Builder builder) {
		this.properties = properties;
		this.client = builder.baseUrl(properties.apiBase()).build();
	}

	private static SimpleClientHttpRequestFactory timeouts() {
		SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
		factory.setConnectTimeout(Duration.ofSeconds(5));
		factory.setReadTimeout(Duration.ofSeconds(15));
		return factory;
	}

	@Override
	public boolean enabled() {
		return properties.enabled();
	}

	/**
	 * Network errors (timeouts, resets) are retried twice within the call (1 s, then 2 s); an API error is not. What
	 * still fails is retried by the purge outbox with backoff. One purge at a time (Cloudflare rate-limits per zone).
	 */
	@Override
	@Retryable(includes = ResourceAccessException.class, maxRetries = 2, delay = 1000, multiplier = 2)
	@ConcurrencyLimit(1)
	public void purge(List<String> urls) {
		if (urls.size() > MAX_URLS) {
			throw new IllegalArgumentException("At most " + MAX_URLS + " URLs per purge");
		}
		Map<?, ?> answer = client.post()
			.uri("/zones/{zone}/purge_cache", properties.zoneId())
			.header("Authorization", "Bearer " + properties.purgeToken())
			.contentType(MediaType.APPLICATION_JSON)
			.body(Map.of("files", urls))
			.retrieve()
			.body(Map.class);
		if (answer == null || !Boolean.TRUE.equals(answer.get("success"))) {
			throw new IllegalStateException("Cloudflare purge failed: " + (answer == null ? "empty answer" : answer.get("errors")));
		}
	}

}
