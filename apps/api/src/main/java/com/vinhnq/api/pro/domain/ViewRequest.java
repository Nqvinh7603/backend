package com.vinhnq.api.pro.domain;

import com.vinhnq.api.shared.domain.InvalidInputException;
import java.util.Locale;
import java.util.regex.Pattern;

/**
 * The full answer of a Pro question (access = pro) about to be served (reported by the web proxy). {@code question} is
 * {@code <topic>/<slug>}; {@code country} the two-letter code from Cloudflare (null when unknown). {@code mock}: the
 * answer is revealed inside a timed mock interview (a member without Pro then spends that day's mock trial).
 * {@code proOnly}: the question is pro_only or max, so no trial use ever unlocks it. {@code maxOnly}: the question is
 * max, so only members who read Max-only questions open it ({@link MaxQuestions}).
 */
public record ViewRequest(String question, String ip, String country, String userAgent, boolean mock, boolean proOnly,
		boolean maxOnly) {

	public ViewRequest(String question, String ip, String country, String userAgent) {
		this(question, ip, country, userAgent, false, false, false);
	}

	public ViewRequest(String question, String ip, String country, String userAgent, boolean mock) {
		this(question, ip, country, userAgent, mock, false, false);
	}

	private static final Pattern KEY = Pattern.compile("[a-z0-9][a-z0-9-]*/[a-z0-9][a-z0-9-]*");

	private static final Pattern COUNTRY = Pattern.compile("[A-Z]{2}");

	public ViewRequest {
		if (question == null || question.length() > 200 || !KEY.matcher(question).matches()) {
			throw new InvalidInputException("question must be <topic>/<slug>");
		}
		String c = country == null ? "" : country.strip().toUpperCase(Locale.ROOT);
		// Cloudflare sends XX (unknown) and T1 (Tor); keep only real ISO codes.
		country = COUNTRY.matcher(c).matches() && !"XX".equals(c) ? c : null;
		ip = ip == null || ip.isBlank() ? null : ip.strip();
		userAgent = userAgent == null || userAgent.isBlank() ? null : userAgent.strip();
		proOnly = proOnly || maxOnly;
	}

}
