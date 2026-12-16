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
 * Up to two reminders for an unpaid order whose VietQR was shown (owner decision 13/12/2026; before: one reminder 3
 * hours before expiry, only after a copy). Checkout data: of 47 members who saw the QR in a week, 2 copied a field.
 *
 * <ul>
 * <li>Reminder 1: {@link #FIRST_AFTER} after the QR was first shown ({@link #firstAt}).</li>
 * <li>Reminder 2: {@link #SECOND_LEAD} before the order expires, about hour 20 of a 24-hour order
 * ({@link #secondAt}), at least {@link #MIN_GAP} after reminder 1.</li>
 * </ul>
 * Never in the first {@link #FIRST_AFTER} after the QR, never in quiet hours ({@link #QUIET_FROM}–{@link #QUIET_UNTIL},
 * Vietnam time), a run late by more than {@link #GRACE} of waking hours skips that slot. At most two per order, one
 * order per member every {@link #PER_USER} (an order they replaced by a newer one does not count); none when the
 * member paid another order meanwhile or their live paid access already covers the order (paid Pro is still reminded
 * about a Max upgrade, a notebook or a combo, 16/12/2026), none for staff / owner accounts. Transactional mail about the member's own order (no consent, no marketing cap,
 * like the payment-confirmed mail; the admin Email screen can switch it off), but it stays quiet when the provider's
 * daily allowance is down to {@link #PROVIDER_RESERVE} so sign-in and payment mail keep going out.
 */
@Service
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class OrderReminders {

	static final Duration FIRST_AFTER = Duration.ofHours(1);

	static final Duration SECOND_LEAD = Duration.ofHours(4);

	/** Reminder 2 needs this much time before expiry once moved out of quiet hours; otherwise the evening before. */
	static final Duration LAST_CALL = Duration.ofMinutes(30);

	static final Duration MIN_GAP = Duration.ofHours(4);

	static final Duration GRACE = Duration.ofHours(1);

	static final Duration PER_USER = Duration.ofDays(7);

	static final LocalTime QUIET_FROM = LocalTime.of(22, 0);

	static final LocalTime QUIET_UNTIL = LocalTime.of(7, 30);

	/** A reminder 2 that would land in the night goes out the evening before at this time instead. */
	static final LocalTime EVENING = LocalTime.of(21, 0);

	/** Provider mails kept free for sign-in, password and payment mail. */
	static final long PROVIDER_RESERVE = 20;

	private static final int BATCH = 200;

	private final OrderReminderRepository reminders;

	private final PaymentRepository payments;

	private final UserService users;

	private final ProMails mails;

	private final MailService mail;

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
		return run(now, mail.providerRoom());
	}

	/** @param room mails the provider still accepts today ({@link MailService#providerRoom()}) */
	@Transactional
	public int run(Instant now, long room) {
		ZoneId zone = properties.dayZone();
		// Off on the admin Email screen: nothing is recorded, so switching it back on still reaches orders now due.
		if (!automations.isEnabled(MailAutomation.ORDER_REMINDER) || quiet(now, zone)) {
			return 0;
		}
		int sent = 0;
		for (OrderReminderRepository.Candidate candidate : reminders.candidates(now, FIRST_AFTER, PER_USER, BATCH)) {
			if (room - sent <= PROVIDER_RESERVE) {
				break;
			}
			PaymentOrder order = candidate.order();
			int seq = slot(candidate, now, zone);
			if (seq == 0) {
				continue;
			}
			Optional<AppUser> user = users.findById(order.userId()).filter(AppUser::isActive);
			boolean claimed = order.status() == OrderStatus.PAID_CLAIMED;
			if (user.isEmpty() || !reminders.record(order.id(), order.userId(), seq, claimed ? "CLAIMED" : "PENDING",
					now, now.minus(PER_USER))) {
				continue;
			}
			mails.orderReminder(user.get(), order, payments.plan(order.planCode(), now).orElse(null), claimed);
			sent++;
		}
		return sent;
	}

	/**
	 * Which reminder of this order is due at {@code now} (outside quiet hours, checked by the caller): 2, 1, or 0 for
	 * none. Reminder 2 wins when both are due (only one mail per run and order).
	 */
	static int slot(OrderReminderRepository.Candidate candidate, Instant now, ZoneId zone) {
		PaymentOrder order = candidate.order();
		if (!now.isBefore(order.expiresAt()) || now.isBefore(candidate.qrAt().plus(FIRST_AFTER))) {
			return 0;
		}
		Optional<Instant> second = secondAt(order.createdAt(), order.expiresAt(), zone);
		boolean gapOk = candidate.lastSentAt() == null || !candidate.lastSentAt().isAfter(now.minus(MIN_GAP));
		if (second.isPresent() && inWindow(second.get(), now, zone) && gapOk) {
			return 2;
		}
		Instant first = firstAt(candidate.qrAt(), zone);
		if (!candidate.firstSent() && candidate.lastSentAt() == null && inWindow(first, now, zone)
				&& now.isBefore(order.expiresAt().minus(LAST_CALL))) {
			return 1;
		}
		return 0;
	}

	private static boolean inWindow(Instant at, Instant now, ZoneId zone) {
		return !now.isBefore(at) && now.isBefore(deadline(at, zone));
	}

	/** {@link #FIRST_AFTER} after the QR, moved out of quiet hours to the next {@link #QUIET_UNTIL}. */
	static Instant firstAt(Instant qrAt, ZoneId zone) {
		return outOfNight(qrAt.plus(FIRST_AFTER), zone);
	}

	/**
	 * {@link #SECOND_LEAD} before expiry; in quiet hours it moves to the next {@link #QUIET_UNTIL} if that is still
	 * {@link #LAST_CALL} before expiry, else to {@link #EVENING} the evening before. Empty when that is not at least
	 * {@link #FIRST_AFTER} after the order was created.
	 */
	static Optional<Instant> secondAt(Instant createdAt, Instant expiresAt, ZoneId zone) {
		Instant at = expiresAt.minus(SECOND_LEAD);
		if (quiet(at, zone)) {
			Instant morning = outOfNight(at, zone);
			if (!morning.isAfter(expiresAt.minus(LAST_CALL))) {
				at = morning;
			}
			else {
				ZonedDateTime local = at.atZone(zone);
				java.time.LocalDate day = local.toLocalTime().isBefore(QUIET_UNTIL) ? local.toLocalDate().minusDays(1)
						: local.toLocalDate();
				at = day.atTime(EVENING).atZone(zone).toInstant();
			}
		}
		return at.isBefore(createdAt.plus(FIRST_AFTER)) ? Optional.empty() : Optional.of(at);
	}

	private static Instant outOfNight(Instant at, ZoneId zone) {
		if (!quiet(at, zone)) {
			return at;
		}
		ZonedDateTime local = at.atZone(zone);
		ZonedDateTime morning = local.toLocalDate().atTime(QUIET_UNTIL).atZone(zone);
		return (local.toLocalTime().isBefore(QUIET_UNTIL) ? morning : morning.plusDays(1)).toInstant();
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

}
