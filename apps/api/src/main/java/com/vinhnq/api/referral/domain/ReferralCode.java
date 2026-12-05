package com.vinhnq.api.referral.domain;

import java.security.SecureRandom;
import java.util.Locale;
import java.util.regex.Pattern;

/**
 * A member's personal referral code: 8 random base32 chars ({@code a-z}, {@code 2-7}, 40 bits), so codes cannot be
 * guessed or enumerated. In links it is written {@code ?ref=r-<code>}; the web proxy keeps the bare code in cookie
 * {@code sr_rf}.
 */
public final class ReferralCode {

	public static final String LINK_PREFIX = "r-";

	private static final char[] ALPHABET = "abcdefghijklmnopqrstuvwxyz234567".toCharArray();

	private static final int LENGTH = 8;

	private static final Pattern FORMAT = Pattern.compile("[a-z2-7]{8}");

	private static final SecureRandom RANDOM = new SecureRandom();

	private ReferralCode() {
	}

	public static String generate() {
		char[] code = new char[LENGTH];
		for (int i = 0; i < LENGTH; i++) {
			code[i] = ALPHABET[RANDOM.nextInt(ALPHABET.length)];
		}
		return new String(code);
	}

	/**
	 * Cookie or link value to a code: accepts {@code abcd2345} or {@code r-abcd2345} in any case. @return null when
	 * malformed (a tampered cookie never reaches the database)
	 */
	public static String parse(String value) {
		if (value == null) {
			return null;
		}
		String code = value.strip().toLowerCase(Locale.ROOT);
		if (code.startsWith(LINK_PREFIX)) {
			code = code.substring(LINK_PREFIX.length());
		}
		return FORMAT.matcher(code).matches() ? code : null;
	}

}
