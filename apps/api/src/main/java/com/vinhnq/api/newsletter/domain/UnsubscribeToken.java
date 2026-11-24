package com.vinhnq.api.newsletter.domain;

import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.util.Base64;
import java.util.OptionalLong;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

/**
 * Stateless one-click unsubscribe token: {@code v1.<userId>.<HMAC-SHA256(key, "newsletter-unsubscribe:v1:" +
 * userId)>} in URL-safe Base64. It never expires (an old newsletter must still unsubscribe) and only ever turns the
 * newsletter off or back on for that one user; rotating the key invalidates every link already sent.
 */
public final class UnsubscribeToken {

	private static final String PURPOSE = "newsletter-unsubscribe:v1:";

	private static final Pattern FORMAT = Pattern.compile("v1\\.([1-9][0-9]{0,18})\\.([A-Za-z0-9_-]{43})");

	private UnsubscribeToken() {
	}

	public static String sign(long userId, byte[] key) {
		return "v1." + userId + "." + mac(userId, key);
	}

	/** The user id the token was signed for, or empty if it is malformed or the signature does not match. */
	public static OptionalLong verify(String token, byte[] key) {
		if (token == null) {
			return OptionalLong.empty();
		}
		Matcher m = FORMAT.matcher(token);
		if (!m.matches()) {
			return OptionalLong.empty();
		}
		long userId;
		try {
			userId = Long.parseLong(m.group(1));
		}
		catch (NumberFormatException e) {
			return OptionalLong.empty();
		}
		byte[] expected = mac(userId, key).getBytes(StandardCharsets.US_ASCII);
		byte[] actual = m.group(2).getBytes(StandardCharsets.US_ASCII);
		return MessageDigest.isEqual(expected, actual) ? OptionalLong.of(userId) : OptionalLong.empty();
	}

	private static String mac(long userId, byte[] key) {
		try {
			Mac hmac = Mac.getInstance("HmacSHA256");
			hmac.init(new SecretKeySpec(key, "HmacSHA256"));
			byte[] digest = hmac.doFinal((PURPOSE + userId).getBytes(StandardCharsets.US_ASCII));
			return Base64.getUrlEncoder().withoutPadding().encodeToString(digest);
		}
		catch (GeneralSecurityException e) {
			throw new IllegalStateException("HmacSHA256 is always available", e);
		}
	}

}
