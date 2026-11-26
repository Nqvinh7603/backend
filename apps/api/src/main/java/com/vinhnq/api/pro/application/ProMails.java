package com.vinhnq.api.pro.application;

import com.vinhnq.api.mail.application.MailComposer;
import com.vinhnq.api.mail.application.MailService;
import com.vinhnq.api.mail.domain.MailKinds;
import com.vinhnq.api.mail.domain.MailLocale;
import com.vinhnq.api.pro.domain.AdminOrder;
import com.vinhnq.api.pro.domain.Plan;
import com.vinhnq.api.pro.domain.ProAlert;
import com.vinhnq.api.pro.domain.PaymentOrder;
import com.vinhnq.api.user.domain.AppUser;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import org.springframework.stereotype.Component;

/** Every Pro email, queued in the caller's transaction (outbox). Admin mails are Vietnamese. */
@Component
class ProMails {

	private static final DateTimeFormatter DATE = DateTimeFormatter.ofPattern("dd/MM/yyyy");

	private final MailService mail;

	private final MailComposer composer;

	private final ProProperties properties;

	ProMails(MailService mail, MailComposer composer, ProProperties properties) {
		this.mail = mail;
		this.composer = composer;
		this.properties = properties;
	}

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
				"/pro/", List.of(), date(expiresAt.minusSeconds(1))));
	}

	void paid(AppUser user, PaymentOrder order, Plan plan, Instant expiresAt) {
		MailLocale locale = MailLocale.ofTag(user.locale());
		String planName = plan == null ? order.planCode() : plan.name(locale.tag());
		mail.enqueue(composer.notice(MailKinds.PRO_PAYMENT_CONFIRMED, "proPaid", locale, user.email(), user.name(),
				"/interview/", List.of(), planName, period(locale, expiresAt), order.code()));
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
