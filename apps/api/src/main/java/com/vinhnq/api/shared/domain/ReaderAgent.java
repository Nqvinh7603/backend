package com.vinhnq.api.shared.domain;

/**
 * Cheap bot filter on the User-Agent for anonymous counters (post read beacon, Discord click). Real browsers always send one; crawlers, link previews,
 * headless browsers and HTTP libraries are not readers. Not a security boundary (a script can fake a browser UA): the
 * per-IP daily cap and the per-day dedupe bound what one client can add.
 */
public final class ReaderAgent {

	private ReaderAgent() {
	}

	/** @return true for a browser-looking User-Agent; blank or bot-like ones are not counted */
	public static boolean isReader(String userAgent) {
		return !BotUserAgent.isBot(userAgent) && userAgent.startsWith("Mozilla/");
	}

}
