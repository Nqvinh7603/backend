package com.vinhnq.api.pro.application;

import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.util.HexFormat;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Keyed hashes of IP addresses, user agents and session ids for the view log: comparable within our database,
 * useless elsewhere. Key: PRO_HASH_SECRET, else derived from CONTENT_TOKEN / GOOGLE_CLIENT_SECRET.
 */
@Component
class ProHasher {

	private final byte[] key;

	ProHasher(ProProperties properties, @Value("${app.internal.content-token:}") String contentToken,
			@Value("${spring.security.oauth2.client.registration.google.client-secret:}") String googleSecret) {
		String source = notBlank(properties.hashSecret()) ? properties.hashSecret()
				: notBlank(contentToken) ? contentToken : notBlank(googleSecret) ? googleSecret : "steelreed-dev";
		try {
			this.key = MessageDigest.getInstance("SHA-256")
				.digest(("pro-view-hash:" + source).getBytes(StandardCharsets.UTF_8));
		}
		catch (GeneralSecurityException e) {
			throw new IllegalStateException(e);
		}
	}

	/** Hex HMAC-SHA256 of {@code purpose:value}, or null when value is null. */
	String hash(String purpose, String value) {
		if (value == null) {
			return null;
		}
		try {
			Mac mac = Mac.getInstance("HmacSHA256");
			mac.init(new SecretKeySpec(key, "HmacSHA256"));
			return HexFormat.of().formatHex(mac.doFinal((purpose + ":" + value).getBytes(StandardCharsets.UTF_8)));
		}
		catch (GeneralSecurityException e) {
			throw new IllegalStateException(e);
		}
	}

	private static boolean notBlank(String value) {
		return value != null && !value.isBlank();
	}

}
