package com.vinhnq.api.mail.domain;

/** A rendered email; {@code kind} groups messages for throttling and diagnostics. */
public record MailMessage(String kind, String to, String subject, String html, String text) {
}
