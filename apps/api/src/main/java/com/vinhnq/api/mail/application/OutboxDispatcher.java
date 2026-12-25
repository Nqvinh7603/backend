package com.vinhnq.api.mail.application;

import com.vinhnq.api.mail.domain.MailDelivered;
import com.vinhnq.api.mail.domain.MailLink;
import com.vinhnq.api.mail.domain.MailMessage;
import com.vinhnq.api.mail.domain.OutboxMail;
import com.vinhnq.api.mail.domain.RetryPolicy;
import com.vinhnq.api.mail.domain.BulkQuota;
import com.vinhnq.api.mail.persistence.MailOutboxRepository;
import com.vinhnq.api.mail.persistence.MemberMailDayRepository;
import com.vinhnq.api.shared.config.AppProperties;
import com.vinhnq.api.shared.domain.VnDay;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Sends due outbox rows. Each batch runs in one transaction holding {@code FOR UPDATE SKIP LOCKED} row locks, so
 * concurrent dispatchers never pick the same row; failures are rescheduled with exponential backoff and marked
 * FAILED after {@code app.mail.max-attempts}. Delivery is at-least-once: a crash between SMTP accepting a mail
 * and the commit re-sends it.
 */
@Service
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
@Slf4j
public class OutboxDispatcher {

	/** Longer than any calendar month, so the admin Email screen can count the whole month (Resend: 3,000 a month). */
	private static final Duration RETENTION = Duration.ofDays(40);

	/** The bulk cap counts sends in a rolling window, like Gmail's own daily limit. */
	static final Duration BULK_WINDOW = Duration.ofHours(24);

	/** When a campaign mail postponed by the one-a-day rule may go out, Vietnam time. */
	static final LocalTime MORNING = LocalTime.of(8, 0);

	private final MailOutboxRepository outbox;

	private final MemberMailDayRepository days;

	private final MailQuota quota;

	private final MailTransport transport;

	private final MailProperties properties;

	private final ApplicationEventPublisher events;

	private final AppProperties app;

	int batchSize() {
		return properties.batchSize();
	}

	/**
	 * Transactional mail first; the rest of the batch goes to bulk mail while {@link BulkQuota#remaining()} has room.
	 * Bulk rows over the cap simply stay PENDING (no attempt is spent) and go out once older sends leave the window, so
	 * a campaign larger than the cap finishes over several days.
	 *
	 * @return number of rows processed (sent, rescheduled, postponed or dropped)
	 */
	@Transactional
	public int deliverDue() {
		return deliverDue(Instant.now());
	}

	@Transactional
	public int deliverDue(Instant now) {
		int batch = properties.batchSize();
		List<OutboxMail> due = new ArrayList<>(outbox.claimDue(batch));
		int handled = due.size();
		int room = batch - due.size();
		if (room > 0) {
			List<OutboxMail> bulk = outbox.claimDueBulk((int) Math.min(room, quota.at(now).remaining()));
			handled += bulk.size();
			// Every day row is taken before the first SMTP call: a conflict that aborts the transaction sends nothing twice.
			bulk.stream()
				.sorted(Comparator.comparing(OutboxMail::userId, Comparator.nullsFirst(Comparator.naturalOrder())))
				.filter(mail -> admit(mail, now))
				.forEach(due::add);
		}
		List<MailDelivered.Item> done = due.stream().filter(this::deliver).map(this::delivered).toList();
		if (!done.isEmpty()) {
			events.publishEvent(new MailDelivered(done));
		}
		return handled;
	}

	/**
	 * Whether a campaign mail may go out now. The member said no since it was queued: dropped. They already had a study or
	 * marketing mail today: postponed to {@link #MORNING} tomorrow (never the middle of the night).
	 */
	private boolean admit(OutboxMail mail, Instant now) {
		if (mail.userId() == null) {
			return true;
		}
		if (!days.accepts(mail.userId(), mail.message().kind())) {
			outbox.delete(mail.id());
			return false;
		}
		LocalDate today = VnDay.of(now);
		if (!days.claim(mail.userId(), today, mail.message().kind(), mail.id(), now)) {
			outbox.postpone(mail.id(), today.plusDays(1).atTime(MORNING).atZone(VnDay.ZONE).toInstant());
			return false;
		}
		return true;
	}

	@Transactional
	public int purgeFinished() {
		Instant before = Instant.now().minus(RETENTION);
		days.purgeBefore(before);
		return outbox.deleteFinishedBefore(before);
	}

	/** @return whether this mail is finished: sent, or given up on */
	private boolean deliver(OutboxMail mail) {
		try {
			transport.send(mail.message());
			outbox.markSent(mail.id());
			return true;
		}
		catch (Exception e) {
			int attempts = mail.attempts() + 1;
			String error = e.getClass().getSimpleName() + ": " + e.getMessage();
			if (RetryPolicy.exhausted(attempts, properties.maxAttempts())) {
				log.error("Giving up on mail {} ({}) after {} attempts: {}", mail.id(), mail.message().kind(),
						attempts, error);
				outbox.markFailed(mail.id(), error);
				return true;
			}
			else {
				log.warn("Mail {} ({}) failed, attempt {}: {}", mail.id(), mail.message().kind(), attempts, error);
				outbox.markRetry(mail.id(), Instant.now().plus(RetryPolicy.delayAfter(attempts)), error);
				return false;
			}
		}
	}

	private MailDelivered.Item delivered(OutboxMail mail) {
		MailMessage m = mail.message();
		return new MailDelivered.Item(mail.id(), m.kind(), m.to(), mail.userId(), m.subject(),
				MailLink.firstPath(m.text(), app.baseUrl()));
	}

}
