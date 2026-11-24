package com.vinhnq.api.mail.application;

import com.vinhnq.api.mail.domain.BulkQuota;
import com.vinhnq.api.mail.domain.DeliveryStats;
import com.vinhnq.api.mail.domain.MailMessage;
import com.vinhnq.api.mail.persistence.MailOutboxRepository;
import java.time.Duration;
import java.time.Instant;
import java.util.Collection;
import java.util.Map;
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

	private final MailProperties properties;

	MailService(MailOutboxRepository outbox, MailProperties properties) {
		this.outbox = outbox;
		this.properties = properties;
	}

	@Transactional(propagation = Propagation.MANDATORY)
	public void enqueue(MailMessage message) {
		outbox.add(message);
	}

	/** A bulk mail of a campaign: sent after transactional mail and within the daily cap. */
	@Transactional(propagation = Propagation.MANDATORY)
	public void enqueueBulk(long campaignId, MailMessage message) {
		outbox.addBulk(campaignId, message);
	}

	/** Delivery counts per campaign; campaigns without outbox rows are absent. */
	@Transactional(readOnly = true)
	public Map<Long, DeliveryStats> campaignStats(Collection<Long> campaignIds) {
		return outbox.statsByCampaign(campaignIds);
	}

	/** Bulk mails sent in the last 24 hours and the cap they count against. */
	@Transactional(readOnly = true)
	public BulkQuota bulkQuota() {
		return new BulkQuota(outbox.countBulkSentSince(Instant.now().minus(OutboxDispatcher.BULK_WINDOW)),
				properties.bulkDailyCap());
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
