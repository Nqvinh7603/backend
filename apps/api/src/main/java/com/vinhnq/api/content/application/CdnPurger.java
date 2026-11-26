package com.vinhnq.api.content.application;

import java.util.List;

/** Port to the CDN: purge these absolute URLs (at most {@link #MAX_URLS} per call). */
public interface CdnPurger {

	/** Cloudflare accepts at most 30 URLs per purge-by-URL call on non-Enterprise plans. */
	int MAX_URLS = 30;

	boolean enabled();

	/** @throws RuntimeException when the CDN did not confirm the purge (the outbox retries) */
	void purge(List<String> urls);

}
