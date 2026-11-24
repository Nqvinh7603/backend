package com.vinhnq.api.mail.application;

import com.vinhnq.api.mail.domain.OutboxMail;
import com.vinhnq.api.mail.domain.RetryPolicy;
import com.vinhnq.api.mail.persistence.MailOutboxRepository;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Sends due outbox rows. Each batch runs in one transaction holding {@code FOR UPDATE SKIP LOCKED} row locks, so
 * concurrent dispatchers never pick the same row; failures are rescheduled with exponential backoff and marked
 * FAILED after {@code app.mail.max-attempts}. Delivery is at-least-once: a crash between SMTP accepting a mail
 * and the commit re-sends it.
 */
@Service
public class OutboxDispatcher {

	private static final Logger log = LoggerFactory.getLogger(OutboxDispatcher.class);

	private static final Duration RETENTION = Duration.ofDays(30);

	private final MailOutboxRepository outbox;

	private final MailTransport transport;

	private final MailProperties properties;

	OutboxDispatcher(MailOutboxRepository outbox, MailTransport transport, MailProperties properties) {
		this.outbox = outbox;
		this.transport = transport;
		this.properties = properties;
	}

	int batchSize() {
		return properties.batchSize();
	}

	/** @return number of rows processed (sent or rescheduled) */
	@Transactional
	public int deliverDue() {
		List<OutboxMail> due = outbox.claimDue(properties.batchSize());
		due.forEach(this::deliver);
		return due.size();
	}

	@Transactional
	public int purgeFinished() {
		return outbox.deleteFinishedBefore(Instant.now().minus(RETENTION));
	}

	private void deliver(OutboxMail mail) {
		try {
			transport.send(mail.message());
			outbox.markSent(mail.id());
		}
		catch (Exception e) {
			int attempts = mail.attempts() + 1;
			String error = e.getClass().getSimpleName() + ": " + e.getMessage();
			if (RetryPolicy.exhausted(attempts, properties.maxAttempts())) {
				log.error("Giving up on mail {} ({}) after {} attempts: {}", mail.id(), mail.message().kind(),
						attempts, error);
				outbox.markFailed(mail.id(), error);
			}
			else {
				log.warn("Mail {} ({}) failed, attempt {}: {}", mail.id(), mail.message().kind(), attempts, error);
				outbox.markRetry(mail.id(), Instant.now().plus(RetryPolicy.delayAfter(attempts)), error);
			}
		}
	}

}
