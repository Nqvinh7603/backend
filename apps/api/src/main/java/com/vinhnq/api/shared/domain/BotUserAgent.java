package com.vinhnq.api.shared.domain;

import java.util.regex.Pattern;

/** Shared User-Agent bot/crawler/heuristic match for anonymous counters (reads, funnel, landings). */
public final class BotUserAgent {

	private static final Pattern BOT = Pattern.compile(
			"bot|crawl|spider|slurp|preview|headless|lighthouse|pagespeed|facebookexternalhit|meta-externalagent|embedly|"
					+ "whatsapp|telegram|zalo|curl|wget|python|python-requests|httpclient|java/|okhttp|go-http|axios|"
					+ "node-fetch|undici|postman|insomnia|scrapy|phantom|selenium|puppeteer|playwright|monitor|uptime|"
					+ "feed|rss",
			Pattern.CASE_INSENSITIVE);

	private BotUserAgent() {
	}

	public static boolean isBot(String userAgent) {
		return userAgent == null || userAgent.isBlank() || userAgent.length() > 1000 || BOT.matcher(userAgent).find();
	}

}