package com.vinhnq.api.pro.application;

import com.vinhnq.api.mail.application.MailAutomations;
import com.vinhnq.api.mail.application.MailService;
import com.vinhnq.api.mail.domain.MailAutomation;
import com.vinhnq.api.pro.domain.OrderStatus;
import com.vinhnq.api.pro.domain.PaymentOrder;
import com.vinhnq.api.pro.persistence.OrderReminderRepository;
import com.vinhnq.api.pro.persistence.PaymentRepository;
import com.vinhnq.api.user.application.UserService;
import com.vinhnq.api.user.domain.AppUser;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.Optional;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * One reminder for an unpaid order whose VietQR was shown (owner 20/12/2026: one mail about an hour after the order
 * was created; before: two mails, the first ~1h after the QR, the second a few hours before expiry). Checkout data:
 * buyers who leave do so within a minute; auto-created orders without a QR are not reminded.
 *
 * <p>
 * Sent about {@link #FIRST_AFTER} after the order was created, only when the buyer saw the QR ({@code funnel_event}).
 * Never in quiet hours ({@link #QUIET_FROM}–{@link #QUIET_UNTIL}, Vietnam time), a run late by more than
 * {@link #GRACE} of waking hours skips that slot. At most one per order, one order per member every {@link #PER_USER}
 * (an order they replaced by a newer one does not count); none when the member paid another order meanwhile or their
 * live paid access already covers the order, none for staff / owner accounts. Transactional mail (no consent, no
 * marketing cap; admin Email screen can switch it off), quiet when the provider allowance is down to
 * {@link #PROVIDER_RESERVE}.
 */
@Service
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class OrderReminders {

	static final Duration FIRST_AFTER = Duration.ofHours(1);

	static final Duration GRACE = Duration.ofHours(1);

	static final Duration PER_USER = Duration.ofDays(7);

	static final LocalTime QUIET_FROM = LocalTime.of(22, 0);

	static final LocalTime QUIET_UNTIL = LocalTime.of(7, 30);

	/**
	 * Provider mails kept free for sign-in and password mail. Below the headroom bulk mail leaves
	 * ({@code MAIL_PROVIDER_HEADROOM}, 20): that headroom is for payment mail like this one. At 20 a running campaign
	 * left exactly 20, and no buyer was reminded for as long as it lasted (23/12/2026).
	 */
	static final long PROVIDER_RESERVE = 5;

	private static final int BATCH = 200;

	private final OrderReminderRepository reminders;

	private final PaymentRepository payments;

	private final UserService users;

	private final ProMails mails;

	private final MailService mail;

	private final ProProperties properties;

	private final MailAutomations automations;

	private final Clock clock;

	@Transactional
	public int run() {
		return run(clock.instant());
	}

	/** @return reminders queued */
	@Transactional
	public int run(Instant now) {
		return run(now, mail.providerRoom());
	}

	/** @param room mails the provider still accepts today ({@link MailService#providerRoom()}) */
	@Transactional
	public int run(Instant now, long room) {
		ZoneId zone = properties.dayZone();
		if (!automations.isEnabled(MailAutomation.ORDER_REMINDER) || quiet(now, zone)) {
			return 0;
		}
		int sent = 0;
		for (OrderReminderRepository.Candidate candidate : reminders.candidates(now, FIRST_AFTER, PER_USER, BATCH)) {
			if (room - sent <= PROVIDER_RESERVE) {
				break;
			}
			PaymentOrder order = candidate.order();
			if (slot(candidate, now, zone) != 1) {
				continue;
			}
			Optional<AppUser> user = users.findById(order.userId()).filter(AppUser::isActive);
			boolean claimed = order.status() == OrderStatus.PAID_CLAIMED;
			if (user.isEmpty() || !reminders.record(order.id(), order.userId(), 1, claimed ? "CLAIMED" : "PENDING", now,
					now.minus(PER_USER))) {
				continue;
			}
			mails.orderReminder(user.get(), order, payments.plan(order.planCode(), now).orElse(null), claimed);
			sent++;
		}
		return sent;
	}

	/** @return 1 when the single reminder is due at {@code now} (outside quiet hours, checked by the caller), else 0 */
	static int slot(OrderReminderRepository.Candidate candidate, Instant now, ZoneId zone) {
		PaymentOrder order = candidate.order();
		if (!now.isBefore(order.expiresAt()) || candidate.firstSent() || candidate.lastSentAt() != null) {
			return 0;
		}
		Instant due = firstAt(order.createdAt(), zone);
		if (now.isBefore(due) || !inWindow(due, now, zone)) {
			return 0;
		}
		return 1;
	}

	private static boolean inWindow(Instant at, Instant now, ZoneId zone) {
		return !now.isBefore(at) && now.isBefore(deadline(at, zone));
	}

	/** {@link #FIRST_AFTER} after the order was created, moved out of quiet hours to the next {@link #QUIET_UNTIL}. */
	static Instant firstAt(Instant createdAt, ZoneId zone) {
		return outOfNight(createdAt.plus(FIRST_AFTER), zone);
	}

	private static Instant outOfNight(Instant at, ZoneId zone) {
		if (!quiet(at, zone)) {
			return at;
		}
		ZonedDateTime local = at.atZone(zone);
		ZonedDateTime morning = local.toLocalDate().atTime(QUIET_UNTIL).atZone(zone);
		return (local.toLocalTime().isBefore(QUIET_UNTIL) ? morning : morning.plusDays(1)).toInstant();
	}

	static Instant deadline(Instant at, ZoneId zone) {
		Instant end = at.plus(GRACE);
		ZonedDateTime local = at.atZone(zone);
		Instant night = local.toLocalDate().atTime(QUIET_FROM).atZone(zone).toInstant();
		if (!end.isAfter(night)) {
			return end;
		}
		return local.toLocalDate().plusDays(1).atTime(QUIET_UNTIL).atZone(zone).toInstant()
			.plus(Duration.between(night, end));
	}

	static boolean quiet(Instant at, ZoneId zone) {
		LocalTime time = at.atZone(zone).toLocalTime();
		return !time.isBefore(QUIET_FROM) || time.isBefore(QUIET_UNTIL);
	}

}