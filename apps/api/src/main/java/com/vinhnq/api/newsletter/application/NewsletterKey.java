package com.vinhnq.api.newsletter.application;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * HMAC key of the unsubscribe links: {@code NEWSLETTER_SECRET} when set, else derived from
 * {@code GOOGLE_CLIENT_SECRET} (already required, and never sent to a browser), so the current VPS {@code .env}
 * works unchanged. Either way the raw secret is hashed with a purpose label first. Changing the source secret
 * invalidates the links in mails already sent (those readers can still switch it off on /me).
 */
@Component
class NewsletterKey {

	private final byte[] key;

	NewsletterKey(@Value("${app.newsletter.secret:}") String secret,
			@Value("${spring.security.oauth2.client.registration.google.client-secret:}") String googleSecret) {
		String source = secret != null && !secret.isBlank() ? secret
				: googleSecret != null && !googleSecret.isBlank() ? googleSecret : null;
		if (source == null) {
			throw new IllegalStateException(
					"Set NEWSLETTER_SECRET (or GOOGLE_CLIENT_SECRET) to sign newsletter unsubscribe links");
		}
		try {
			this.key = MessageDigest.getInstance("SHA-256")
				.digest(("newsletter-unsubscribe-key:" + source).getBytes(StandardCharsets.UTF_8));
		}
		catch (NoSuchAlgorithmException e) {
			throw new IllegalStateException("SHA-256 is always available", e);
		}
	}

	byte[] bytes() {
		return key.clone();
	}

}
