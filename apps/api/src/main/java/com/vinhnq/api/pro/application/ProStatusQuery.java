package com.vinhnq.api.pro.application;

import com.vinhnq.api.pro.domain.AccessTimeline;
import com.vinhnq.api.pro.domain.PaymentOrder;
import com.vinhnq.api.pro.domain.ProRequest;
import com.vinhnq.api.pro.domain.ProStatus;
import com.vinhnq.api.pro.domain.TrialUsage;
import com.vinhnq.api.pro.domain.WeekUpgrade;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Everything the checkout / "Pro của tôi" screen reads ({@code GET /api/pro/status}), in ONE read-only transaction:
 * the user row comes from the persistence context after the first load and their role permissions from
 * {@code UserService#actorById}'s per-transaction memo, instead of five separate look-ups (17 → 11 SQL statements per
 * request, measured with {@code HotPathBench}). Same reads, same results as before.
 */
@Service
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class ProStatusQuery {

	private final EntitlementService entitlements;

	private final PaymentService payments;

	private final TrialService trials;

	private final ProRequestService requests;

	private final MaxLaunchService maxLaunch;

	private final ExpiryOfferService expiryOffers;

	/**
	 * {@code discounts}: Max price offers by plan code (absent = none); {@code upgrades}: what each Max plan does to
	 * the member's Pro, by plan code; {@code trial} null for Pro members; {@code expiryOffer} the trial-expiry reminder / offer, null when none;
	 * {@code weekUpgrades}: the 7-day upgrade credit by plan code (absent = none); {@code neverPaid}: no order of this
	 * member was ever confirmed; {@code earlyBuyer}: keeps the Max-only questions with any Pro ({@code MaxQuestions}).
	 * Callers reprice an open Max order BEFORE this (that is a write).
	 */
	public record Snapshot(ProStatus status, List<PaymentService.PlanOffer> offers, LocalDate today,
			AccessTimeline timeline, Map<String, PaymentService.MaxDiscount> discounts,
			Map<String, PaymentService.MaxUpgrade> upgrades, PaymentOrder current,
			TrialUsage trial, ProRequest latestRequest, PaymentService.ComboOffer combo, boolean maxLaunchVisible,
			boolean paymentsEnabled, boolean autoConfirm, com.vinhnq.api.pro.domain.ExpiryOffer expiryOffer,
			Map<String, WeekUpgrade> weekUpgrades, boolean neverPaid, boolean earlyBuyer,
			PaymentService.CourseOffer course) {
	}

	@Transactional(readOnly = true)
	public Snapshot load(long userId) {
		ProStatus status = entitlements.status(userId);
		List<PaymentService.PlanOffer> offers = payments.offers(userId);
		Map<String, PaymentService.MaxDiscount> discounts = new LinkedHashMap<>();
		for (PaymentService.PlanOffer offer : offers) {
			payments.maxDiscount(userId, offer.plan()).ifPresent(d -> discounts.put(offer.plan().code(), d));
		}
		AccessTimeline timeline = entitlements.timeline(userId);
		Map<String, PaymentService.MaxUpgrade> upgrades = payments.maxUpgrades(userId,
				offers.stream().map(PaymentService.PlanOffer::plan).toList());
		java.time.Instant now = payments.now();
		Map<String, WeekUpgrade> weekUpgrades = new LinkedHashMap<>();
		for (PaymentService.PlanOffer offer : offers) {
			payments.weekUpgrade(userId, offer.plan(), now).ifPresent(w -> weekUpgrades.put(offer.plan().code(), w));
		}
		return new Snapshot(status, offers, payments.today(), timeline, discounts, upgrades,
				payments.current(userId).orElse(null), status.isPro() ? null : trials.usage(userId),
				requests.latest(userId).orElse(null), payments.combo(userId).orElse(null), maxLaunch.visibleTo(userId),
				payments.paymentsEnabled(), payments.autoConfirm(), expiryOffers.current(userId).orElse(null),
				weekUpgrades, !payments.hasPaid(userId), entitlements.keepsMaxQuestions(userId),
				payments.course(userId).orElse(null));
	}

}
