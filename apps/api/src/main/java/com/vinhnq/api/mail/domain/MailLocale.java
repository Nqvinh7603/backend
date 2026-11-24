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

}
