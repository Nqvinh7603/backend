package com.vinhnq.api.mail.application;

import com.vinhnq.api.mail.domain.MailMessage;
import com.vinhnq.api.mail.persistence.MailOutboxRepository;
import java.time.Duration;
import java.time.Instant;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Transactional outbox: an email is a row written in the caller's transaction, so it is sent (by
 * {@link OutboxDispatcher}) only if that transaction commits, and never lost if SMTP is down.
 */
@Service
public class MailService {

	private final MailOutboxRepository outbox;

	MailService(MailOutboxRepository outbox) {
		this.outbox = outbox;
	}

	@Transactional(propagation = Propagation.MANDATORY)
	public void enqueue(MailMessage message) {
		outbox.add(message);
	}

	/**
	 * Whether {@code max} messages of this kind already went to the recipient within {@code window}; callers skip
	 * sending (and issuing a new token) so "resend" / "forgot password" cannot flood an inbox.
	 */
	@Transactional(propagation = Propagation.MANDATORY)
	public boolean isThrottled(String recipient, String kind, int max, Duration window) {
		return outbox.countSince(recipient, kind, Instant.now().minus(window)) >= max;
	}

}
