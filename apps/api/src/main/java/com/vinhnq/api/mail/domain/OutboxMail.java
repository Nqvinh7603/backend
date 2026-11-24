package com.vinhnq.api.mail.domain;

/** A queued email claimed for delivery. */
public record OutboxMail(long id, MailMessage message, int attempts) {
}
