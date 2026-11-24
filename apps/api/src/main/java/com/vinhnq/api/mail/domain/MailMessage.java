package com.vinhnq.api.mail.domain;

/**
 * A rendered email; {@code kind} groups messages for throttling and diagnostics. {@code listUnsubscribe}, when set,
 * is an https URL accepting the RFC 8058 one-click POST; it is sent as {@code List-Unsubscribe}.
 */
public record MailMessage(String kind, String to, String subject, String html, String text, String listUnsubscribe) {

	public MailMessage(String kind, String to, String subject, String html, String text) {
		this(kind, to, subject, html, text, null);
	}

}
