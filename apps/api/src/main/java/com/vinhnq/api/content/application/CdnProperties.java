package com.vinhnq.api.content.application;

import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Cloudflare edge cache purge after content status changes.
 * @param zoneId CF_ZONE_ID
 * @param purgeToken CF_PURGE_TOKEN (API token with Zone.Cache Purge); blank: purging is a logged no-op
 * @param delay wait before purging, so every web instance has revalidated (they poll the status every 3 s)
 * @param apiBase Cloudflare API root (tests point it elsewhere)
 */
@ConfigurationProperties("app.cdn")
public record CdnProperties(String zoneId, String purgeToken, Duration delay, String apiBase) {

	public CdnProperties {
		delay = delay == null ? Duration.ofSeconds(10) : delay;
		apiBase = apiBase == null || apiBase.isBlank() ? "https://api.cloudflare.com/client/v4" : apiBase;
	}

	public boolean enabled() {
		return zoneId != null && !zoneId.isBlank() && purgeToken != null && !purgeToken.isBlank();
	}

}
