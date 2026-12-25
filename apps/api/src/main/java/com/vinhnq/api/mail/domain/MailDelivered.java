package com.vinhnq.api.mail.domain;

import java.util.List;

/**
 * Raised once per outbox batch, in its transaction, with the mails that left for good: accepted by the provider, or given
 * up on after the last attempt (then the bell is the only copy the member gets). One event for the whole batch: one per
 * mail would have a campaign batch open a database connection each, all at once.
 */
public record MailDelivered(List<Item> mails) {

	public MailDelivered {
		mails = List.copyOf(mails);
	}

	/**
	 * {@code userId} is set for study and marketing mail only; {@code path} is the mail's main link when it is a page of
	 * this site. Never carries the mail's text.
	 */
	public record Item(long mailId, String kind, String recipient, Long userId, String subject, String path) {
	}

}
