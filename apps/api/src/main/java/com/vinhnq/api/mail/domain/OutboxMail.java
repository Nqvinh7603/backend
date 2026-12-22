package com.vinhnq.api.mail.domain;

/** A queued email claimed for delivery; {@code userId} is the member a study / marketing mail is for, else null. */
public record OutboxMail(long id, MailMessage message, int attempts, Long userId) {
}
