package com.vinhnq.api.shared.domain;

import java.util.regex.Pattern;

/**
 * Cheap bot filter on the User-Agent for anonymous counters (post read beacon, Discord click). Real browsers always send one; crawlers, link previews,
 * headless browsers and HTTP libraries are not readers. Not a security boundary (a script can fake a browser UA): the
 * per-IP daily cap and the per-day dedupe bound what one client can add.
 */
public final class ReaderAgent {

	private static final Pattern BOT = Pattern.compile(
			"bot|crawl|spider|slurp|preview|headless|lighthouse|pagespeed|facebookexternalhit|embedly|whatsapp|"
					+ "curl|wget|python|httpclient|java/|okhttp|go-http|axios|node-fetch|undici|postman|insomnia|"
					+ "scrapy|phantom|selenium|puppeteer|playwright|monitor|uptime|feed|rss",
			Pattern.CASE_INSENSITIVE);

	private ReaderAgent() {
	}

	/** @return true for a browser-looking User-Agent; blank or bot-like ones are not counted */
	public static boolean isReader(String userAgent) {
		return userAgent != null && !userAgent.isBlank() && userAgent.length() <= 1000
				&& userAgent.startsWith("Mozilla/") && !BOT.matcher(userAgent).find();
	}

}
