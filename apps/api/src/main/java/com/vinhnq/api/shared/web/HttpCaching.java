package com.vinhnq.api.shared.web;

import jakarta.servlet.http.HttpServletResponse;
import java.time.Duration;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;

/**
 * Cache-Control for reads that are the same for every guest: CDN and browsers may keep them briefly; anything
 * personalised (a signed-in reader's flags) is private and never stored.
 */
public final class HttpCaching {

	private HttpCaching() {
	}

	public static void publicFor(HttpServletResponse response, Duration maxAge) {
		response.setHeader(HttpHeaders.CACHE_CONTROL,
				CacheControl.maxAge(maxAge).cachePublic().staleWhileRevalidate(maxAge.multipliedBy(2)).getHeaderValue());
		response.addHeader(HttpHeaders.VARY, "Cookie");
	}

	public static void privateNoStore(HttpServletResponse response) {
		response.setHeader(HttpHeaders.CACHE_CONTROL, CacheControl.noStore().cachePrivate().getHeaderValue());
	}

}
