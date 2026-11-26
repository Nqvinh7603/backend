package com.vinhnq.api.shared.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * @param contentToken shared secret of the web app for {@code /api/internal/**} (CONTENT_TOKEN, sent as
 *     {@code X-Content-Token}); blank disables those endpoints, and the web app then falls back to Markdown statuses
 */
@ConfigurationProperties("app.internal")
public record InternalProperties(String contentToken) {

	public boolean enabled() {
		return contentToken != null && !contentToken.isBlank();
	}

}
