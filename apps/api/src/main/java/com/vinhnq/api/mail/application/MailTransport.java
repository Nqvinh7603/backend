package com.vinhnq.api.mail.application;

import com.vinhnq.api.mail.domain.MailMessage;
import jakarta.mail.MessagingException;
import jakarta.mail.internet.InternetAddress;
import jakarta.mail.internet.MimeMessage;
import java.io.UnsupportedEncodingException;
import java.nio.charset.StandardCharsets;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.mail.MailException;
import org.springframework.mail.MailSendException;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.resilience.annotation.ConcurrencyLimit;
import org.springframework.resilience.annotation.Retryable;
import org.springframework.stereotype.Component;

/** SMTP delivery of one message as multipart/alternative (text + HTML). */
@Component
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class MailTransport {

	private final JavaMailSender sender;

	private final MailProperties properties;

	/**
	 * A transient SMTP failure (connection reset, 4xx) is retried twice within the call (0.5 s, then 1 s); what still
	 * fails goes back to the outbox, which retries with its own longer backoff. At most two sends run at once.
	 */
	@Retryable(includes = MailSendException.class, maxRetries = 2, delay = 500, multiplier = 2)
	@ConcurrencyLimit(2)
	public void send(MailMessage message) throws MessagingException, UnsupportedEncodingException, MailException {
		if (properties.from() == null || properties.from().isBlank()) {
			throw new IllegalStateException("MAIL_FROM (or MAIL_USERNAME) is not configured");
		}
		MimeMessage mime = sender.createMimeMessage();
		MimeMessageHelper helper = new MimeMessageHelper(mime, true, StandardCharsets.UTF_8.name());
		helper.setFrom(new InternetAddress(properties.from(), properties.fromName(), StandardCharsets.UTF_8.name()));
		if (properties.replyTo() != null && !properties.replyTo().isBlank()) {
			helper.setReplyTo(properties.replyTo());
		}
		helper.setTo(message.to());
		helper.setSubject(message.subject());
		helper.setText(message.text(), message.html());
		if (message.listUnsubscribe() != null) {
			// RFC 2369 + RFC 8058: mail apps show their own "Unsubscribe" and POST to the URL without a login.
			mime.setHeader("List-Unsubscribe", "<" + message.listUnsubscribe() + ">");
			mime.setHeader("List-Unsubscribe-Post", "List-Unsubscribe=One-Click");
		}
		sender.send(mime);
	}

}
