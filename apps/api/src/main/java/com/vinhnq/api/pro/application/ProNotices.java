package com.vinhnq.api.pro.application;

import com.vinhnq.api.mail.application.MailAutomations;
import com.vinhnq.api.mail.domain.MailAutomation;
import com.vinhnq.api.pro.domain.AccessTimeline;
import com.vinhnq.api.pro.domain.AdminOrder;
import com.vinhnq.api.pro.domain.Entitlement;
import com.vinhnq.api.pro.domain.ProAlert;
import com.vinhnq.api.pro.persistence.EntitlementRepository;
import com.vinhnq.api.pro.persistence.PaymentRepository;
import com.vinhnq.api.pro.persistence.ViewRepository;
import com.vinhnq.api.user.application.UserService;
import java.time.Instant;
import java.util.List;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Scheduled mail: the hourly admin digest and "Pro ends soon" notices. */
@Service
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class ProNotices {

	private static final int BATCH = 200;

	private final ViewRepository views;

	private final PaymentRepository payments;

	private final EntitlementRepository entitlements;

	private final EntitlementService entitlementService;

	private final UserService users;

	private final ProMails mails;

	private final ProProperties properties;

	private final MailAutomations automations;

	/** @return whether a digest was queued (nothing new = no mail) */
	@Transactional
	public boolean sendDigest() {
		Instant now = Instant.now();
		List<ProAlert> alerts = views.undigested(BATCH);
		List<AdminOrder> claims = payments.staleClaims(now.minus(properties.claimReminderAge()), BATCH);
		if (alerts.isEmpty() && claims.isEmpty()) {
			return false;
		}
		mails.digest(alerts, claims);
		views.markDigested(alerts.stream().map(ProAlert::id).toList(), now);
		payments.markReminded(claims.stream().map(c -> c.order().id()).toList(), now);
		return true;
	}

	/**
	 * Tells holders whose Pro period ends soon ({@link EntitlementRepository#endingSoon}), once per entitlement; skipped
	 * when a later grant continues the period (the user does not actually lose Pro then). Max has its own words and
	 * renewal link, and is announced even when Pro continues after it.
	 * @return mails queued
	 */
	@Transactional
	public int sendExpiring() {
		return sendExpiring(Instant.now());
	}

	@Transactional
	public int sendExpiring(Instant now) {
		// Switched off on the admin Email screen: nothing is marked notified, so switching it back on still reaches
		// everyone whose Pro has not ended by then.
		if (!automations.isEnabled(MailAutomation.PRO_EXPIRING)) {
			return 0;
		}
		int sent = 0;
		for (Entitlement e : entitlements.endingSoon(now, BATCH)) {
			if (!entitlements.markNotified(e.id(), now)) {
				continue;
			}
			if (e.isMax()) {
				// Max is told about by itself: when it ends the member may still have Pro, but no longer Max.
				AccessTimeline timeline = entitlementService.timeline(e.userId());
				if (e.expiresAt().equals(timeline.maxUntil())) {
					users.findById(e.userId())
						.ifPresent(user -> mails.maxExpiring(user, e.expiresAt(), timeline.proAfterMax()));
					sent++;
				}
				continue;
			}
			Instant end = entitlementService.status(e.userId()).expiresAt();
			if (end != null && end.equals(e.expiresAt())) {
				users.findById(e.userId()).ifPresent(user -> mails.expiring(user, end));
				sent++;
			}
		}
		return sent;
	}

}
