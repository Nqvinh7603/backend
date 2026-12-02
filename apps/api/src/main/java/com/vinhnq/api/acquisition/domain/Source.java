package com.vinhnq.api.acquisition.domain;

import java.util.regex.Pattern;

/**
 * A traffic source key as written by the web proxy: lower-case letters, digits, dots and dashes, 1 to 40 chars
 * (e.g. {@code threads}, {@code google}, {@code unikorn}, {@code viblo.asia}, {@code direct}). Anything else is rejected,
 * so a tampered cookie cannot store arbitrary text.
 */
public final class Source {

	private static final Pattern FORMAT = Pattern.compile("[a-z0-9][a-z0-9.-]{0,39}");

	private Source() {
	}

	public static boolean isValid(String value) {
		return value != null && FORMAT.matcher(value).matches();
	}

}
