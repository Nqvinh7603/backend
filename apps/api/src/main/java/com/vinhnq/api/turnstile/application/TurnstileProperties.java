package com.vinhnq.api.turnstile.application;

import java.time.Duration;
import java.util.List;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Cloudflare Turnstile on the password forms (app.turnstile.*). Verification is on only when both keys are set, so
 * deploying before the widget exists never locks anyone out.
 * @param siteKey TURNSTILE_SITE_KEY (public); served to the web app by {@code GET /api/auth/turnstile}
 * @param secret TURNSTILE_SECRET; never leaves the API
 * @param hostnames TURNSTILE_HOSTNAMES (comma separated); blank: the host of APP_BASE_URL
 * @param verifyUrl siteverify endpoint (tests point it elsewhere)
 * @param timeout read timeout of one siteverify call; Cloudflare not answering in time fails the request closed
 */
@ConfigurationProperties("app.turnstile")
public record TurnstileProperties(String siteKey, String secret, List<String> hostnames, String verifyUrl,
		Duration timeout) {

	static final String SITEVERIFY = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

	public TurnstileProperties {
		siteKey = siteKey == null ? "" : siteKey.strip();
		secret = secret == null ? "" : secret.strip();
		hostnames = hostnames == null ? List.of()
				: hostnames.stream().map(String::strip).filter(h -> !h.isEmpty()).map(String::toLowerCase).toList();
		verifyUrl = verifyUrl == null || verifyUrl.isBlank() ? SITEVERIFY : verifyUrl;
		timeout = timeout == null ? Duration.ofSeconds(3) : timeout;
	}

	public boolean enabled() {
		return !siteKey.isEmpty() && !secret.isEmpty();
	}

}
