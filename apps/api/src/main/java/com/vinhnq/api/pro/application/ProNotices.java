package com.vinhnq.api.pro.application;

import com.vinhnq.api.pro.domain.AdminOrder;
import com.vinhnq.api.pro.domain.Entitlement;
import com.vinhnq.api.pro.domain.ProAlert;
import com.vinhnq.api.pro.persistence.EntitlementRepository;
import com.vinhnq.api.pro.persistence.PaymentRepository;
import com.vinhnq.api.pro.persistence.ViewRepository;
import com.vinhnq.api.user.application.UserService;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Scheduled mail: the hourly admin digest and "Pro ends in 7 days" notices. */
@Service
public class ProNotices {

	private static final int BATCH = 200;

	private final ViewRepository views;

	private final PaymentRepository payments;

	private final EntitlementRepository entitlements;

	private final EntitlementService entitlementService;

	private final UserService users;

	private final ProMails mails;

	private final ProProperties properties;

	ProNotices(ViewRepository views, PaymentRepository payments, EntitlementRepository entitlements,
			EntitlementService entitlementService, UserService users, ProMails mails, ProProperties properties) {
		this.views = views;
		this.payments = payments;
		this.entitlements = entitlements;
		this.entitlementService = entitlementService;
		this.users = users;
		this.mails = mails;
		this.properties = properties;
	}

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
	 * Tells holders whose Pro period ends within 7 days, once per entitlement; skipped when a later grant
	 * continues the period (the user does not actually lose Pro then).
	 * @return mails queued
	 */
	@Transactional
	public int sendExpiring() {
		Instant now = Instant.now();
		int sent = 0;
		for (Entitlement e : entitlements.expiringBetween(now, now.plus(Duration.ofDays(7)), BATCH)) {
			if (!entitlements.markNotified(e.id(), now)) {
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
