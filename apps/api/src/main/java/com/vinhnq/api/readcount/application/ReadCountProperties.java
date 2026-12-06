package com.vinhnq.api.readcount.application;

import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Per-post read counter ({@code app.read-count.*}).
 *
 * @param ipDailyCap most reads one (hashed) IP address adds per day across all posts (default 200)
 * @param publicMin smallest total the public endpoint lists; the web shows nothing below it (default 50)
 * @param retention how long rolled-up rows are kept for the per-day dedupe (default 3 days)
 * @param cacheFor Cache-Control max-age of the public totals (default 5 minutes)
 */
@ConfigurationProperties("app.read-count")
public record ReadCountProperties(Integer ipDailyCap, Integer publicMin, Duration retention, Duration cacheFor) {

	public ReadCountProperties {
		ipDailyCap = ipDailyCap == null ? 200 : Math.max(1, ipDailyCap);
		publicMin = publicMin == null ? 50 : Math.max(1, publicMin);
		retention = retention == null ? Duration.ofDays(3) : retention;
		cacheFor = cacheFor == null ? Duration.ofMinutes(5) : cacheFor;
	}

}
