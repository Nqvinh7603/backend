package com.vinhnq.api.mail.application;

import com.vinhnq.api.mail.domain.MailMessage;
import jakarta.mail.MessagingException;
import jakarta.mail.internet.InternetAddress;
import jakarta.mail.internet.MimeMessage;
import java.io.UnsupportedEncodingException;
import java.nio.charset.StandardCharsets;
import org.springframework.mail.MailException;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Component;

/** SMTP delivery of one message as multipart/alternative (text + HTML). */
@Component
class MailTransport {

	private final JavaMailSender sender;

	private final MailProperties properties;

	MailTransport(JavaMailSender sender, MailProperties properties) {
		this.sender = sender;
		this.properties = properties;
	}

	void send(MailMessage message) throws MessagingException, UnsupportedEncodingException, MailException {
		if (properties.from() == null || properties.from().isBlank()) {
			throw new IllegalStateException("MAIL_USERNAME is not configured");
		}
		MimeMessage mime = sender.createMimeMessage();
		MimeMessageHelper helper = new MimeMessageHelper(mime, true, StandardCharsets.UTF_8.name());
		helper.setFrom(new InternetAddress(properties.from(), properties.fromName(), StandardCharsets.UTF_8.name()));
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
