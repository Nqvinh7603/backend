package com.vinhnq.api.mail.application;

import com.vinhnq.api.mail.domain.BulkQuota;
import com.vinhnq.api.mail.domain.DeliveryStats;
import com.vinhnq.api.mail.domain.MailMessage;
import com.vinhnq.api.mail.domain.MarketingCap;
import com.vinhnq.api.mail.persistence.MailOutboxRepository;
import com.vinhnq.api.mail.persistence.MarketingSendRepository;
import java.time.Duration;
import java.time.Instant;
import java.util.Collection;
import java.util.Map;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Transactional outbox: an email is a row written in the caller's transaction, so it is sent (by
 * {@link OutboxDispatcher}) only if that transaction commits, and never lost if SMTP is down.
 */
@Service
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class MailService {

	private final MailOutboxRepository outbox;

	private final MailProperties properties;

	private final MarketingSendRepository marketing;

	@Transactional(propagation = Propagation.MANDATORY)
	public void enqueue(MailMessage message) {
		outbox.add(message);
	}

	/** A bulk mail of a campaign: sent after transactional mail and within the daily cap. */
	@Transactional(propagation = Propagation.MANDATORY)
	public void enqueueBulk(long campaignId, MailMessage message) {
		outbox.addBulk(campaignId, message);
	}

	/**
	 * The one way to queue marketing mail (newsletter, re-engagement, offers) to a member: enforces
	 * {@link MarketingCap} centrally. Consent is the caller's check (its recipient query).
	 *
	 * @param campaignId the newsletter campaign (bulk, under the daily cap), or null for a single mail
	 * @return false when the member already had {@link MarketingCap#PER_MONTH} marketing mails this month (nothing
	 * queued)
	 */
	@Transactional(propagation = Propagation.MANDATORY)
	public boolean enqueueMarketing(long userId, String kind, Long campaignId, MailMessage message) {
		if (!marketing.claim(userId, kind, campaignId, MarketingCap.monthStart(Instant.now()), MarketingCap.PER_MONTH)) {
			return false;
		}
		if (campaignId == null) {
			outbox.add(message);
		}
		else {
			outbox.addBulk(campaignId, message);
		}
		return true;
	}

	/** Stops a campaign: its rows still waiting are deleted (sent ones stay). @return rows removed */
	@Transactional(propagation = Propagation.MANDATORY)
	public int cancelPending(long campaignId) {
		return outbox.deletePending(campaignId);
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
	 * Mails the provider still accepts in the rolling 24 hours ({@code app.mail.provider-daily-limit}, Resend free: 100):
	 * the limit minus mails sent in that window and transactional mails still queued. Optional automated mail (order
	 * reminders) checks this and stays quiet near the limit, so sign-in and payment mail keep going out.
	 */
	@Transactional(propagation = Propagation.MANDATORY)
	public long providerRoom() {
		return properties.providerDailyLimit()
				- outbox.countProviderUseSince(Instant.now().minus(OutboxDispatcher.BULK_WINDOW));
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
