package com.vinhnq.api.pro.application;

import com.vinhnq.api.mail.application.MailAutomations;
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
 * One reminder for an unpaid Pro order before it expires (08/12/2026). Opening /me/pro/ already creates an order, so
 * only buyers who showed intent get it: they claimed the transfer, copied a payment field (or left checkout at
 * "copied" / "claimed"), or kept the QR on screen at least {@link #MIN_STAY}.
 *
 * <p>Timing: {@link #LEAD} before the order expires, never in the first {@link #MIN_AGE} after it was created; a send
 * time in quiet hours ({@link #QUIET_FROM}–{@link #QUIET_UNTIL}, Vietnam time) moves to {@link #QUIET_UNTIL} if the
 * order is still valid then. A run late by more than {@link #GRACE} of waking hours skips the order. At most one per
 * order and one per member every {@link #PER_USER}. Transactional (the member's own order): no consent, no marketing
 * cap, like the payment-confirmed mail; the admin Email screen can switch it off.
 */
@Service
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class OrderReminders {

	static final Duration LEAD = Duration.ofHours(3);

	static final Duration MIN_AGE = Duration.ofHours(1);

	static final Duration GRACE = Duration.ofHours(1);

	static final Duration PER_USER = Duration.ofDays(7);

	static final Duration MIN_STAY = Duration.ofSeconds(30);

	static final LocalTime QUIET_FROM = LocalTime.of(22, 0);

	static final LocalTime QUIET_UNTIL = LocalTime.of(7, 30);

	private static final int BATCH = 200;

	private final OrderReminderRepository reminders;

	private final PaymentRepository payments;

	private final UserService users;

	private final ProMails mails;

	private final ProProperties properties;

	private final MailAutomations automations;

	private final Clock clock;

	/**
	 * The scheduled run (every 10 minutes, one replica). Transactional itself: the call to {@link #run(Instant)} below
	 * is a self-call and skips the proxy, and MailService.enqueue needs a surrounding transaction (MANDATORY).
	 */
	@Transactional
	public int run() {
		return run(clock.instant());
	}

	/** @return reminders queued */
	@Transactional
	public int run(Instant now) {
		ZoneId zone = properties.dayZone();
		// Off on the admin Email screen: nothing is recorded, so switching it back on still reaches orders now due.
		if (!automations.isEnabled(MailAutomation.ORDER_REMINDER) || quiet(now, zone)) {
			return 0;
		}
		int sent = 0;
		for (OrderReminderRepository.Candidate candidate : reminders.candidates(now, LEAD, MIN_AGE, PER_USER, MIN_STAY,
				BATCH)) {
			PaymentOrder order = candidate.order();
			// The intent itself is at least MIN_AGE old: no "still waiting" right after a copy or a claim.
			if (!due(order, now, zone) || candidate.intentAt().isAfter(now.minus(MIN_AGE))) {
				continue;
			}
			Optional<AppUser> user = users.findById(order.userId()).filter(AppUser::isActive);
			boolean claimed = order.status() == OrderStatus.PAID_CLAIMED;
			if (user.isEmpty()
					|| !reminders.record(order.id(), order.userId(), claimed ? "CLAIMED" : "PENDING", now,
							now.minus(PER_USER))) {
				continue;
			}
			mails.orderReminder(user.get(), order, payments.plan(order.planCode(), now).orElse(null), claimed);
			sent++;
		}
		return sent;
	}

	/** Whether the reminder of this order goes out at {@code now} (outside quiet hours, checked by the caller). */
	static boolean due(PaymentOrder order, Instant now, ZoneId zone) {
		return sendAt(order.createdAt(), order.expiresAt(), zone)
			.filter(at -> !now.isBefore(at) && now.isBefore(order.expiresAt()) && now.isBefore(deadline(at, zone)))
			.isPresent();
	}

	/**
	 * {@link #LEAD} before expiry but not before {@link #MIN_AGE} after creation, moved out of quiet hours to the next
	 * {@link #QUIET_UNTIL}; empty when the order is no longer valid by then.
	 */
	static Optional<Instant> sendAt(Instant createdAt, Instant expiresAt, ZoneId zone) {
		Instant at = latest(expiresAt.minus(LEAD), createdAt.plus(MIN_AGE));
		ZonedDateTime local = at.atZone(zone);
		if (quiet(at, zone)) {
			ZonedDateTime morning = local.toLocalDate().atTime(QUIET_UNTIL).atZone(zone);
			at = (local.toLocalTime().isBefore(QUIET_UNTIL) ? morning : morning.plusDays(1)).toInstant();
		}
		return at.isBefore(expiresAt) ? Optional.of(at) : Optional.empty();
	}

	/**
	 * {@link #GRACE} after {@code at} counted in waking hours: a send time at 21:55 can still go out at 07:30 the next
	 * morning (the 22:00 run is quiet), one at 14:00 cannot go out at 15:30.
	 */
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

	private static Instant latest(Instant a, Instant b) {
		return a.isAfter(b) ? a : b;
	}

}
