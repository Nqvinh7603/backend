package com.vinhnq.api.invite.domain;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.HexFormat;
import java.util.regex.Pattern;

/** 32 random bytes, URL-safe Base64. Only {@link #hash()} is ever stored. */
public record InviteToken(String value) {

	private static final SecureRandom RANDOM = new SecureRandom();

	private static final Pattern FORMAT = Pattern.compile("[A-Za-z0-9_-]{43}");

	public InviteToken {
		if (!isWellFormed(value)) {
			throw new IllegalArgumentException("Malformed invite token");
		}
	}

	public static InviteToken generate() {
		byte[] bytes = new byte[32];
		RANDOM.nextBytes(bytes);
		return new InviteToken(Base64.getUrlEncoder().withoutPadding().encodeToString(bytes));
	}

	public static boolean isWellFormed(String value) {
		return value != null && FORMAT.matcher(value).matches();
	}

	/** Hex SHA-256 of the token. */
	public String hash() {
		try {
			byte[] digest = MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.US_ASCII));
			return HexFormat.of().formatHex(digest);
		}
		catch (NoSuchAlgorithmException e) {
			throw new IllegalStateException("SHA-256 is always available", e);
		}
	}

}
