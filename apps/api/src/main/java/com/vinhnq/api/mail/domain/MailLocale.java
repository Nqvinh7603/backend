package com.vinhnq.api.mail.domain;

import java.util.Locale;

/** Languages we write emails in; Vietnamese is the site default. */
public enum MailLocale {

	VI, EN;

	/**
	 * @param explicit a {@code locale} field from the request (vi|en), may be null
	 * @param acceptLanguage the Accept-Language header, may be null
	 */
	public static MailLocale resolve(String explicit, String acceptLanguage) {
		String source = explicit != null && !explicit.isBlank() ? explicit : acceptLanguage;
		if (source == null || source.isBlank()) {
			return VI;
		}
		String first = source.strip().toLowerCase(Locale.ROOT);
		return first.startsWith("en") ? EN : VI;
	}

	/** A stored tag ({@code vi|en}); anything else is Vietnamese. */
	public static MailLocale ofTag(String tag) {
		return "en".equalsIgnoreCase(tag) ? EN : VI;
	}

	/** {@code vi} or {@code en}: the html {@code lang}, the stored tag and the web path prefix. */
	public String tag() {
		return name().toLowerCase(Locale.ROOT);
	}

	public Locale toLocale() {
		return Locale.forLanguageTag(tag());
	}

}
