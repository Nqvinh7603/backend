package com.vinhnq.api.mail.application;

import com.vinhnq.api.mail.domain.BulkQuota;
import com.vinhnq.api.mail.domain.DeliveryStats;
import com.vinhnq.api.mail.domain.MailKinds;
import com.vinhnq.api.mail.domain.MailMessage;
import com.vinhnq.api.mail.domain.MarketingCap;
import com.vinhnq.api.mail.persistence.MailOutboxRepository;
import com.vinhnq.api.mail.persistence.MarketingSendRepository;
import com.vinhnq.api.mail.persistence.MemberMailDayRepository;
import com.vinhnq.api.shared.domain.VnDay;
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

	private final MemberMailDayRepository days;

	private final MailQuota quota;

	/** Account, payment and admin mail: always sent, first. Study and marketing mail has its own ways in, below. */
	@Transactional(propagation = Propagation.MANDATORY)
	public void enqueue(MailMessage message) {
		if (MailKinds.MARKETING.contains(message.kind())) {
			throw new IllegalArgumentException(message.kind() + " is study or marketing mail: use enqueueStudy or "
					+ "enqueueMarketing");
		}
		outbox.add(message);
	}

	/**
	 * Study mail (starter questions, review reminder, weekly digest) to a member: carries no offer, so it leaves
	 * {@link MarketingCap} alone, but it is the member's one study / marketing mail of the Vietnam day of {@code now}.
	 * Who may get it is the caller's recipient query.
	 *
	 * @return false when the member already had one today (nothing queued)
	 */
	@Transactional(propagation = Propagation.MANDATORY)
	public boolean enqueueStudy(long userId, Instant now, MailMessage message) {
		requireOneClickUnsubscribe(message);
		if (!days.claim(userId, VnDay.of(now), message.kind(), null, now)) {
			return false;
		}
		outbox.addFor(userId, null, message);
		return true;
	}

	/**
	 * The one way to queue marketing mail (campaigns, re-engagement, offers) to a member: enforces {@link MarketingCap}
	 * and one study / marketing mail a day. Automated mail takes its day here; a campaign row takes it when it is sent
	 * ({@link OutboxDispatcher}), which may be days later. The opt-out is the caller's check (its recipient query),
	 * repeated for campaigns at sending time.
	 *
	 * @param campaignId the campaign (bulk, under the daily cap), or null for a single mail
	 * @return false when the member already had {@link MarketingCap#PER_MONTH} marketing mails this month, or an
	 * automated mail finds the day taken (nothing queued)
	 */
	@Transactional(propagation = Propagation.MANDATORY)
	public boolean enqueueMarketing(long userId, String kind, Long campaignId, Instant now, MailMessage message) {
		requireOneClickUnsubscribe(message);
		if (campaignId == null && !days.claim(userId, VnDay.of(now), kind, null, now)) {
			return false;
		}
		if (!marketing.claim(userId, kind, campaignId, MarketingCap.monthStart(now), MarketingCap.PER_MONTH)) {
			if (campaignId == null) {
				days.release(userId, VnDay.of(now));
			}
			return false;
		}
		outbox.addFor(userId, campaignId, message);
		return true;
	}

	private static void requireOneClickUnsubscribe(MailMessage message) {
		if (message.listUnsubscribe() == null) {
			throw new IllegalArgumentException(message.kind() + " mail needs a one-click unsubscribe");
		}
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

	/** Study and marketing mail of the 24 hours before {@code now} and the room it leaves. */
	@Transactional(readOnly = true)
	public BulkQuota bulkQuota(Instant now) {
		return quota.at(now);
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
