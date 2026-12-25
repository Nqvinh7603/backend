package com.vinhnq.api.mail.domain;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** The first link of a mail's plain text, when it is a page of this site: every template puts its button first. */
public final class MailLink {

	/** Under every mail: unsubscribe, settings, the site itself. */
	private static final String FOOTER = "\n--\n";

	private static final int MAX = 500;

	private MailLink() {
	}

	/** Path and query, starting with "/", or null. */
	public static String firstPath(String text, String baseUrl) {
		int footer = text.lastIndexOf(FOOTER);
		String content = footer < 0 ? text : text.substring(0, footer);
		Matcher m = Pattern.compile("(?<![\\w/])" + Pattern.quote(baseUrl) + "(/[^\\s<>\"]*)?(?=[\\s<>\"]|$)").matcher(content);
		if (!m.find()) {
			return null;
		}
		String path = m.group(1) == null ? "/" : m.group(1);
		return path.startsWith("//") || path.length() > MAX ? null : path;
	}

}
