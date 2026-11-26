package com.vinhnq.api.pro.domain;

import java.util.random.RandomGenerator;
import java.util.regex.Pattern;

/**
 * Transfer memo of an order: {@code SR} + 5 characters from an alphabet without look-alikes (no 0 O 1 I L), e.g.
 * {@code SR7F3K2}; 31^5 ≈ 28.6 million codes, uniqueness is enforced by the database (retry on clash).
 */
public final class MemoCode {

	public static final String ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

	private static final Pattern FORMAT = Pattern.compile("SR[" + ALPHABET + "]{5}");

	private MemoCode() {
	}

	public static String generate(RandomGenerator random) {
		StringBuilder code = new StringBuilder("SR");
		for (int i = 0; i < 5; i++) {
			code.append(ALPHABET.charAt(random.nextInt(ALPHABET.length())));
		}
		return code.toString();
	}

	public static boolean isWellFormed(String code) {
		return code != null && FORMAT.matcher(code).matches();
	}

}
