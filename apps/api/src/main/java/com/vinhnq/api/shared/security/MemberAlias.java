package com.vinhnq.api.shared.security;

import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Anonymous, stable alias of a member on public boards ("Học viên #K7Q2MX"): six Crockford base-32 characters of an
 * HMAC of the user id. Keyed, so the alias of a small sequential id cannot be brute-forced back to it; it reveals
 * nothing about the name or email. Key: LEADERBOARD_ALIAS_SECRET, else derived from CONTENT_TOKEN /
 * GOOGLE_CLIENT_SECRET (stable as long as the source secret is). Changing the key renames every anonymous row.
 */
@Component
public class MemberAlias {

	public static final int LENGTH = 6;

	private static final char[] ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ".toCharArray();

	private final SecretKeySpec key;

	MemberAlias(@Value("${app.leaderboard.alias-secret:}") String secret,
			@Value("${app.internal.content-token:}") String contentToken,
			@Value("${spring.security.oauth2.client.registration.google.client-secret:}") String googleSecret) {
		String source = notBlank(secret) ? secret
				: notBlank(contentToken) ? contentToken : notBlank(googleSecret) ? googleSecret : "steelreed-dev";
		try {
			byte[] bytes = MessageDigest.getInstance("SHA-256")
				.digest(("leaderboard-alias-key:" + source).getBytes(StandardCharsets.UTF_8));
			this.key = new SecretKeySpec(bytes, "HmacSHA256");
		}
		catch (GeneralSecurityException e) {
			throw new IllegalStateException(e);
		}
	}

	/** Six characters of {@code 0-9A-Z} without I, L, O, U; the same for the same id and key. */
	public String of(long userId) {
		byte[] mac;
		try {
			Mac hmac = Mac.getInstance("HmacSHA256");
			hmac.init(key);
			mac = hmac.doFinal(("member:" + userId).getBytes(StandardCharsets.UTF_8));
		}
		catch (GeneralSecurityException e) {
			throw new IllegalStateException(e);
		}
		long bits = ByteBuffer.wrap(mac, 0, Long.BYTES).getLong();
		char[] out = new char[LENGTH];
		for (int i = 0; i < LENGTH; i++) {
			out[i] = ALPHABET[(int) (bits & 31)];
			bits >>>= 5;
		}
		return new String(out);
	}

	private static boolean notBlank(String value) {
		return value != null && !value.isBlank();
	}

}
