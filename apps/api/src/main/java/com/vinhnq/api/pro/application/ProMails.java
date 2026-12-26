package com.vinhnq.api.pro.application;

import com.vinhnq.api.mail.application.MailComposer;
import com.vinhnq.api.mail.application.MailService;
import com.vinhnq.api.mail.domain.MailKinds;
import com.vinhnq.api.mail.domain.MailLocale;
import com.vinhnq.api.pro.domain.AccessTimeline;
import com.vinhnq.api.pro.domain.AdminOrder;
import com.vinhnq.api.pro.domain.PaymentOrder;
import com.vinhnq.api.pro.domain.Plan;
import com.vinhnq.api.pro.domain.ProAlert;
import com.vinhnq.api.user.domain.AppUser;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

/** Every Pro email, queued in the caller's transaction (outbox). Admin mails are Vietnamese. */
@Component
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class ProMails {

	private static final DateTimeFormatter DATE = DateTimeFormatter.ofPattern("dd/MM/yyyy");

	private static final DateTimeFormatter TIME = DateTimeFormatter.ofPattern("HH:mm dd/MM");

	private final MailService mail;

	private final MailComposer composer;

	private final OfferService offers;

	private final ProProperties properties;

	void newRequest(AppUser user, String goal, String profileUrl) {
		List<String> extra = new ArrayList<>();
		if (goal != null) {
			extra.add(composer.text("proRequest.goal", MailLocale.VI, goal));
		}
		if (profileUrl != null) {
			extra.add(composer.text("proRequest.profile", MailLocale.VI, profileUrl));
		}
		mail.enqueue(composer.notice(MailKinds.PRO_REQUEST_ADMIN, "proRequest", MailLocale.VI,
				properties.adminNotifyEmail(), null, "/admin/", extra, user.email(), displayName(user)));
	}

	void claimed(AppUser user, PaymentOrder order, Plan plan) {
		mail.enqueue(composer.notice(MailKinds.PRO_PAYMENT_CLAIMED, "proClaimed", MailLocale.VI,
				properties.adminNotifyEmail(), null, "/admin/", List.of(), user.email(), order.code(),
				vnd(order.amountVnd()), plan == null ? order.planCode() : plan.nameVi()));
	}

	void digest(List<ProAlert> alerts, List<AdminOrder> claims) {
		List<String> extra = new ArrayList<>();
		for (ProAlert alert : alerts) {
			extra.add(composer.text("proDigest.alert", MailLocale.VI,
					composer.text("proDigest." + alert.kind().name(), MailLocale.VI), alert.user().email(),
					alert.detail() == null ? alert.day().toString() : alert.detail()));
		}
		for (AdminOrder claim : claims) {
			extra.add(composer.text("proDigest.order", MailLocale.VI, claim.order().code(), claim.user().email(),
					vnd(claim.order().amountVnd())));
		}
		mail.enqueue(composer.notice(MailKinds.PRO_DIGEST, "proDigest", MailLocale.VI, properties.adminNotifyEmail(),
				null, "/admin/", extra, alerts.size(), claims.size()));
	}

	void approved(AppUser user, Instant expiresAt) {
		MailLocale locale = MailLocale.ofTag(user.locale());
		mail.enqueue(composer.notice(MailKinds.PRO_APPROVED, "proApproved", locale, user.email(), user.name(),
				"/interview/", List.of(), period(locale, expiresAt)));
	}

	/**
	 * An admin gave Pro directly. {@code hadPro}: the user already had active Pro ending at {@code oldEnd} (never null
	 * then: callers skip the mail when Pro had no end), so the mail says how far it moved; otherwise it is a gift.
	 * {@code newEnd} null = no end. {@code message} (admin's words, may be null) is shown as a quote, escaped.
	 */
	void granted(AppUser user, boolean hadPro, Instant oldEnd, Instant newEnd, String message) {
		MailLocale locale = MailLocale.ofTag(user.locale());
		String quote = message == null ? null : composer.text("proGranted.message", locale, message);
		String prefix;
		Object[] args;
		if (hadPro) {
			prefix = newEnd == null ? "proGranted.extendForever" : "proGranted.extend";
			args = new Object[] { newEnd == null ? 0 : days(lastDay(oldEnd), lastDay(newEnd)), date(oldEnd.minusSeconds(1)),
					newEnd == null ? "" : date(newEnd.minusSeconds(1)) };
		}
		else {
			prefix = newEnd == null ? "proGranted.newForever" : "proGranted.new";
			args = new Object[] {
					newEnd == null ? 0 : days(LocalDate.now(zone()), lastDay(newEnd)),
					newEnd == null ? "" : date(newEnd.minusSeconds(1)) };
		}
		mail.enqueue(composer.quotedNotice(MailKinds.PRO_GRANTED, prefix, locale, user.email(), user.name(),
				hadPro ? "/me/" : "/interview/", List.of(composer.text("proDiscord.join", locale)), quote, args));
	}

	/**
	 * A gift code's Pro was unlocked: the {@link #granted} mail, with a note naming the code and its campaign (may be
	 * null).
	 */
	void giftUnlocked(AppUser user, boolean hadPro, Instant oldEnd, Instant newEnd, String code, String campaign) {
		MailLocale locale = MailLocale.ofTag(user.locale());
		String label = campaign == null || campaign.isBlank() ? code : code + " (" + campaign.strip() + ")";
		granted(user, hadPro, oldEnd, newEnd, composer.text("proGranted.gift", locale, label));
	}

	/**
	 * A Max order was paid: Max until when, and what happens to the member's Pro ("Pro còn N ngày của bạn được giữ,
	 * chạy tiếp từ dd/MM/yyyy"), from {@code timeline} read right after the grant.
	 */
	void maxPaid(AppUser user, PaymentOrder order, Plan plan, AccessTimeline timeline) {
		MailLocale locale = MailLocale.ofTag(user.locale());
		String planName = plan == null ? order.planCode() : plan.name(locale.tag());
		mail.enqueue(composer.notice(MailKinds.PRO_PAYMENT_CONFIRMED, "maxPaid", locale, user.email(), user.name(),
				"/me/pro/", maxLines(locale, timeline), planName, maxUntil(timeline), order.code()));
	}

	/** An admin gave Max directly ({@code message}: their words, may be null). */
	void maxGranted(AppUser user, Instant maxUntil, AccessTimeline timeline, String message) {
		MailLocale locale = MailLocale.ofTag(user.locale());
		String quote = message == null ? null : composer.text("proGranted.message", locale, message);
		mail.enqueue(composer.quotedNotice(MailKinds.PRO_GRANTED, "maxGranted", locale, user.email(), user.name(),
				"/me/pro/", maxLines(locale, timeline), quote, date(maxUntil.minusSeconds(1))));
	}

	/** A gift code's Max was unlocked. */
	void maxGiftUnlocked(AppUser user, Instant maxUntil, AccessTimeline timeline, String code, String campaign) {
		MailLocale locale = MailLocale.ofTag(user.locale());
		String label = campaign == null || campaign.isBlank() ? code : code + " (" + campaign.strip() + ")";
		maxGranted(user, maxUntil, timeline, composer.text("proGranted.gift", locale, label));
	}

	/** The kept-Pro line (if any) and the Discord line of every Max mail. */
	private List<String> maxLines(MailLocale locale, AccessTimeline timeline) {
		List<String> lines = new ArrayList<>();
		if (timeline.max() && timeline.proAfterMax()) {
			lines.add(timeline.proAfterMaxLifetime()
					? composer.text("maxPaid.keepForever", locale, date(timeline.maxUntil()))
					: composer.text("maxPaid.keep", locale, timeline.frozenProDays(), date(timeline.maxUntil())));
		}
		lines.add(composer.text("maxDiscord.join", locale));
		return lines;
	}

	private String maxUntil(AccessTimeline timeline) {
		return timeline.maxUntil() == null ? "" : date(timeline.maxUntil().minusSeconds(1));
	}

	private LocalDate lastDay(Instant end) {
		return end.minusSeconds(1).atZone(zone()).toLocalDate();
	}

	/** Whole days between two local days, at least 1 (a grant through today still reads "1 day"). */
	private static int days(LocalDate from, LocalDate to) {
		return (int) Math.max(1, ChronoUnit.DAYS.between(from, to));
	}

	void rejected(AppUser user, String reason) {
		MailLocale locale = MailLocale.ofTag(user.locale());
		List<String> extra = reason == null ? List.of() : List.of(composer.text("proRejected.why", locale, reason));
		mail.enqueue(composer.notice(MailKinds.PRO_REJECTED, "proRejected", locale, user.email(), user.name(),
				"/pro/", extra));
	}

	void revoked(AppUser user, String reason) {
		MailLocale locale = MailLocale.ofTag(user.locale());
		List<String> extra = reason == null ? List.of() : List.of(composer.text("proRevoked.why", locale, reason));
		mail.enqueue(composer.notice(MailKinds.PRO_REVOKED, "proRevoked", locale, user.email(), user.name(), "/me/",
				extra));
	}

	void expiring(AppUser user, Instant expiresAt) {
		MailLocale locale = MailLocale.ofTag(user.locale());
		mail.enqueue(composer.notice(MailKinds.PRO_EXPIRING, "proExpiring", locale, user.email(), user.name(),
				"/me/pro/?plan=PRO_3M", List.of(composer.text("proDiscord.leave", locale)), date(expiresAt.minusSeconds(1))));
	}

	/** {@code proContinues}: the member's Pro (kept while Max ran) goes on when Max ends. */
	void maxExpiring(AppUser user, Instant expiresAt, boolean proContinues) {
		MailLocale locale = MailLocale.ofTag(user.locale());
		mail.enqueue(composer.notice(MailKinds.PRO_EXPIRING, "maxExpiring", locale, user.email(), user.name(),
				"/me/pro/?plan=MAX_3M",
				List.of(composer.text(proContinues ? "maxExpiring.thenPro" : "maxExpiring.thenFree", locale)),
				date(expiresAt.minusSeconds(1))));
	}

	void paid(AppUser user, PaymentOrder order, Plan plan, Instant expiresAt) {
		MailLocale locale = MailLocale.ofTag(user.locale());
		String planName = plan == null ? order.planCode() : plan.name(locale.tag());
		List<String> lines = new ArrayList<>();
		if (order.bonusMonths() > 0) {
			lines.add(composer.text("proPaid.bonus", locale, order.bonusMonths()));
		}
		lines.add(composer.text("proDiscord.join", locale));
		mail.enqueue(composer.notice(MailKinds.PRO_PAYMENT_CONFIRMED, "proPaid", locale, user.email(), user.name(),
				"/interview/", lines, planName, period(locale, expiresAt), order.code()));
	}

	/** A combo order was paid: Pro is open until {@code expiresAt} and every notebook is the member's for good. */
	void comboPaid(AppUser user, PaymentOrder order, Plan plan, Instant expiresAt) {
		MailLocale locale = MailLocale.ofTag(user.locale());
		String planName = plan == null ? order.planCode() : plan.name(locale.tag());
		mail.enqueue(composer.notice(MailKinds.PRO_PAYMENT_CONFIRMED, "comboPaid", locale, user.email(), user.name(),
				"/notebooks/", List.of(composer.text("proDiscord.join", locale)), planName, period(locale, expiresAt),
				order.code()));
	}

	/** A notebook order was paid: the notebook(s) are the member's for good. */
	void notebookPaid(AppUser user, PaymentOrder order, Plan plan) {
		MailLocale locale = MailLocale.ofTag(user.locale());
		String planName = plan == null ? order.planCode() : plan.name(locale.tag());
		mail.enqueue(composer.notice(MailKinds.PRO_PAYMENT_CONFIRMED, "notebookPaid", locale, user.email(),
				user.name(), "/notebooks/", List.of(), planName, order.code()));
	}

	/** A course order was paid: the course is the member's for good. */
	void coursePaid(AppUser user, PaymentOrder order, Plan plan) {
		MailLocale locale = MailLocale.ofTag(user.locale());
		String planName = plan == null ? order.planCode() : plan.name(locale.tag());
		mail.enqueue(composer.notice(MailKinds.PRO_PAYMENT_CONFIRMED, "coursePaid", locale, user.email(), user.name(),
				"/courses/" + order.course() + "/", List.of(), planName, order.code()));
	}

	/**
	 * Reminder for an unpaid order: plan, amount and memo, a button back to checkout (the same order and QR).
	 * {@code claimed}: the member said they transferred but the money has not arrived, so the copy asks for a receipt
	 * instead of saying the order expires (a claimed order does not expire by itself).
	 */
	void orderReminder(AppUser user, PaymentOrder order, Plan plan, boolean claimed) {
		MailLocale locale = MailLocale.ofTag(user.locale());
		Optional<String> runningVoucher = offers.advertised()
			.flatMap(o -> Optional.ofNullable(o.code()).filter(code -> !code.isBlank()));
		Optional<Integer> lighterVnd = offers.priceNow(OrderReminderCheckout.LIGHTER_PLAN, user.id());
		String checkout = OrderReminderCheckout.path(order, lighterVnd, runningVoucher);
		List<String> details = new ArrayList<>();
		if (OrderReminderCheckout.suggestLighterPro3m(order, lighterVnd)) {
			details.add(composer.text("orderReminder.lighterPro3m", locale));
		}
		if (!claimed) {
			details.add(composer.text("orderReminder.fast", locale, unlocks(locale, order)));
		}
		mail.enqueue(composer.notice(MailKinds.PRO_ORDER_REMINDER, claimed ? "orderReminderClaimed" : "orderReminder",
				locale, user.email(), user.name(), checkout, details, order.code(),
				TIME.format(order.expiresAt().atZone(zone()))));
	}

	/** What opens once an order is paid, for "{0} mở ngay khi tiền về": Pro, Max, the notebook(s) or the course. */
	private String unlocks(MailLocale locale, PaymentOrder order) {
		if (order.isCourse()) {
			return composer.text("orderReminder.course", locale);
		}
		if (order.tier() == com.vinhnq.api.pro.domain.PlanTier.MAX) {
			return "Max";
		}
		boolean notebookOnly = order.notebook() != null && order.months() == 0 && order.days() == 0;
		return notebookOnly ? composer.text("orderReminder.notebook", locale) : "Pro";
	}

	/**
	 * The admin's one-click "Nhắc đơn": a short personal note (plan and price of the order, reply to this mail if the
	 * QR got stuck) and a button back to checkout with the order's plan (the same open order and QR). {@code offer}:
	 * add the 39k-for-3-months line ({@link OrderNudges#offerLine}).
	 */
	void orderNudge(AppUser user, PaymentOrder order, Plan plan, boolean offer) {
		MailLocale locale = MailLocale.ofTag(user.locale());
		String planName = plan == null ? order.planCode() : plan.name(locale.tag());
		String name = user.name() == null || user.name().isBlank() ? composer.text("greeting.fallback", locale)
				: user.name().strip();
		List<String> lines = offer ? List.of(composer.text("orderNudge.offer", locale)) : List.of();
		Optional<String> runningVoucher = offers.advertised()
			.flatMap(o -> Optional.ofNullable(o.code()).filter(code -> !code.isBlank()));
		String checkout = OrderReminderCheckout.path(order,
				offers.priceNow(OrderReminderCheckout.LIGHTER_PLAN, user.id()), runningVoucher);
		mail.enqueue(composer.notice(MailKinds.PRO_ORDER_NUDGE, "orderNudge", locale, user.email(), null, checkout, lines,
				name, planName, composer.vnd(locale, order.amountVnd())));
	}

	private String period(MailLocale locale, Instant expiresAt) {
		return expiresAt == null ? composer.text("proApproved.forever", locale)
				: composer.text("proApproved.until", locale, date(expiresAt.minusSeconds(1)));
	}

	private String date(Instant at) {
		return DATE.format(at.atZone(zone()));
	}

	private ZoneId zone() {
		return properties.dayZone();
	}

	static String vnd(int amount) {
		return String.format(Locale.ROOT, "%,d", amount).replace(',', '.') + " VND";
	}

	private static String displayName(AppUser user) {
		return user.name() == null || user.name().isBlank() ? user.email() : user.name();
	}

}
