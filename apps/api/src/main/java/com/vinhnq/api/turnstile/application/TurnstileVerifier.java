package com.vinhnq.api.turnstile.application;

import com.vinhnq.api.shared.config.AppProperties;
import com.vinhnq.api.turnstile.domain.TurnstileAction;
import com.vinhnq.api.turnstile.domain.TurnstileRejectedException;
import com.vinhnq.api.turnstile.domain.TurnstileUnavailableException;
import java.net.URI;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.retry.RetryPolicy;
import org.springframework.core.retry.RetryTemplate;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

/**
 * Server-side Turnstile check: {@code POST siteverify} with secret, token, client IP and an idempotency key, then
 * {@code success}, {@code hostname} and {@code action} must all match. The browser's word is never taken.
 * <p>
 * Fail-closed: when Cloudflare cannot answer within the timeout the protected request gets a 503 instead of
 * passing unchecked (Google sign-in stays available as the way in). Disabled (either key blank): every call passes.
 */
@Component
@Slf4j
public class TurnstileVerifier {

	/** Cloudflare's documented limit; anything longer is not a Turnstile token. */
	static final int MAX_TOKEN = 2048;

	/**
	 * Cloudflare's test secrets (always pass / always fail / already spent). Their answers carry hostname
	 * {@code example.com} and no action, so those two checks are relaxed for them, and only for them.
	 */
	static final Set<String> TEST_SECRETS = Set.of("1x0000000000000000000000000000000AA",
			"2x0000000000000000000000000000000AA", "3x0000000000000000000000000000000AA");

	static final String TEST_HOSTNAME = "example.com";

	/** Problems from our side of siteverify: retrying with another token would not help, so 503 not 400. */
	private static final Set<String> CONFIG_ERRORS = Set.of("missing-input-secret", "invalid-input-secret",
			"bad-request", "internal-error");

	private final TurnstileProperties properties;

	private final RestClient client;

	/** Network errors only (an answer, even an error answer, is final), 1 retry after 200 ms: login stays snappy. */
	private static final RetryTemplate SITEVERIFY_RETRY = new RetryTemplate(RetryPolicy.builder()
		.includes(ResourceAccessException.class)
		.maxRetries(1)
		.delay(Duration.ofMillis(200))
		.build());

	private final List<String> hostnames;

	private final boolean testSecret;

	@Autowired
	TurnstileVerifier(TurnstileProperties properties, AppProperties app) {
		this(properties, app, RestClient.builder().requestFactory(timeouts(properties.timeout())));
	}

	/** Tests bind a MockRestServiceServer to {@code builder}. */
	TurnstileVerifier(TurnstileProperties properties, AppProperties app, RestClient.Builder builder) {
		this.properties = properties;
		this.client = builder.build();
		this.hostnames = properties.hostnames().isEmpty() ? List.of(URI.create(app.baseUrl()).getHost().toLowerCase())
				: properties.hostnames();
		this.testSecret = TEST_SECRETS.contains(properties.secret());
		if (properties.enabled()) {
			log.info("Turnstile verification on for {}{}", hostnames, testSecret ? " (Cloudflare test secret)" : "");
		}
		else {
			log.warn("Turnstile verification off: TURNSTILE_SITE_KEY and TURNSTILE_SECRET are not both set");
		}
	}

	private static SimpleClientHttpRequestFactory timeouts(Duration read) {
		SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
		factory.setConnectTimeout(Duration.ofSeconds(2));
		factory.setReadTimeout(read);
		return factory;
	}

	public boolean enabled() {
		return properties.enabled();
	}

	/** The public site key for the web app, empty while verification is off (the widget is then not rendered). */
	public Optional<String> siteKey() {
		return enabled() ? Optional.of(properties.siteKey()) : Optional.empty();
	}

	/**
	 * Returns when the token is good (or verification is off); otherwise throws
	 * {@link TurnstileRejectedException} (400) or {@link TurnstileUnavailableException} (503).
	 */
	public void require(String token, TurnstileAction action, String remoteIp) {
		if (!enabled()) {
			return;
		}
		if (token == null || token.isBlank()) {
			throw new TurnstileRejectedException(TurnstileRejectedException.REQUIRED, "Chưa hoàn tất bước kiểm tra chống bot");
		}
		if (token.length() > MAX_TOKEN) {
			throw rejected(action, List.of("token-too-long"));
		}
		Map<?, ?> answer = siteverify(token, remoteIp);
		List<String> errors = errorCodes(answer);
		if (!Boolean.TRUE.equals(answer.get("success"))) {
			if (errors.stream().anyMatch(CONFIG_ERRORS::contains)) {
				log.error("Turnstile siteverify refused our request: {}", errors);
				throw new TurnstileUnavailableException("siteverify error " + errors, null);
			}
			throw rejected(action, errors);
		}
		String hostname = String.valueOf(answer.get("hostname")).toLowerCase();
		boolean hostnameOk = hostnames.contains(hostname) || (testSecret && TEST_HOSTNAME.equals(hostname));
		if (!hostnameOk) {
			throw rejected(action, List.of("hostname-mismatch:" + hostname));
		}
		Object answeredAction = answer.get("action");
		boolean actionOk = action.value().equals(answeredAction) || (testSecret && answeredAction == null);
		if (!actionOk) {
			throw rejected(action, List.of("action-mismatch:" + answeredAction));
		}
	}

	private Map<?, ?> siteverify(String token, String remoteIp) {
		MultiValueMap<String, String> form = new LinkedMultiValueMap<>();
		form.add("secret", properties.secret());
		form.add("response", token);
		if (remoteIp != null && !remoteIp.isBlank()) {
			form.add("remoteip", remoteIp);
		}
		// Lets a later retry of this same check be answered from Cloudflare's cache instead of "already spent".
		form.add("idempotency_key", UUID.randomUUID().toString());
		try {
			// One quick retry when Cloudflare is unreachable; the same idempotency key makes it safe (no "already spent").
			Map<?, ?> answer = SITEVERIFY_RETRY.invoke(() -> client.post()
				.uri(properties.verifyUrl())
				.contentType(MediaType.APPLICATION_FORM_URLENCODED)
				.body(form)
				.retrieve()
				.body(Map.class));
			if (answer == null) {
				throw new TurnstileUnavailableException("siteverify sent an empty answer", null);
			}
			return answer;
		}
		catch (RestClientException ex) {
			log.warn("Turnstile siteverify unreachable: {}", ex.getMessage());
			throw new TurnstileUnavailableException("siteverify unreachable", ex);
		}
	}

	private static List<String> errorCodes(Map<?, ?> answer) {
		return answer.get("error-codes") instanceof List<?> list ? list.stream().map(String::valueOf).toList()
				: List.of();
	}

	private static TurnstileRejectedException rejected(TurnstileAction action, List<String> reasons) {
		log.info("Turnstile rejected a {} request: {}", action.value(), reasons);
		return new TurnstileRejectedException(TurnstileRejectedException.FAILED,
				"Bước kiểm tra chống bot không thành công; hãy thử lại");
	}

}
