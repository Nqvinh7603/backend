package com.vinhnq.api.mail.persistence;

import com.vinhnq.api.mail.domain.MailMessage;
import com.vinhnq.api.mail.domain.OutboxMail;
import java.time.Instant;
import java.util.List;
import org.springframework.stereotype.Repository;

@Repository
public class MailOutboxRepository {

	private static final int MAX_ERROR_LENGTH = 1000;

	private final MailOutboxJpaRepository jpa;

	MailOutboxRepository(MailOutboxJpaRepository jpa) {
		this.jpa = jpa;
	}

	public void add(MailMessage message) {
		jpa.insert(message.kind(), message.to(), message.subject(), message.html(), message.text());
	}

	/** Must run inside a transaction: the row locks are what keeps two senders apart. */
	public List<OutboxMail> claimDue(int batch) {
		return jpa.claimDue(batch).stream().map(MailOutboxEntity::toDomain).toList();
	}

	public void markSent(long id) {
		jpa.markSent(id);
	}

	public void markRetry(long id, Instant nextAttemptAt, String error) {
		jpa.markRetry(id, nextAttemptAt, truncate(error));
	}

	public void markFailed(long id, String error) {
		jpa.markFailed(id, truncate(error));
	}

	public long countSince(String recipient, String kind, Instant since) {
		return jpa.countSince(recipient, kind, since);
	}

	public int deleteFinishedBefore(Instant before) {
		return jpa.deleteFinishedBefore(before);
	}

	private static String truncate(String error) {
		String value = error == null ? "unknown" : error;
		return value.length() > MAX_ERROR_LENGTH ? value.substring(0, MAX_ERROR_LENGTH) : value;
	}

}
