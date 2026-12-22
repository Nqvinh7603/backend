package com.vinhnq.api.pro.web;

import com.vinhnq.api.pro.application.EntitlementService;
import com.vinhnq.api.pro.application.Entitlements;
import com.vinhnq.api.pro.application.MaxLaunchService;
import com.vinhnq.api.pro.domain.AccessTimeline;
import com.vinhnq.api.pro.domain.Feature;
import com.vinhnq.api.pro.domain.FeatureAccess;
import com.vinhnq.api.pro.application.PaymentService;
import com.vinhnq.api.pro.application.ProAccess;
import com.vinhnq.api.pro.application.TrialService;
import com.vinhnq.api.pro.domain.TrialKind;
import com.vinhnq.api.pro.domain.TrialOutcome;
import com.vinhnq.api.pro.domain.TrialAllowance;
import com.vinhnq.api.pro.domain.TrialUsage;
import com.vinhnq.api.pro.application.PaymentService.PlanOffer;
import com.vinhnq.api.pro.application.ProRequestService;
import com.vinhnq.api.pro.application.ProStatusQuery;
import com.vinhnq.api.pro.domain.PaymentOrder;
import com.vinhnq.api.pro.domain.Plan;
import com.vinhnq.api.pro.domain.ProStatus;
import com.vinhnq.api.pro.domain.ExpiryOffer;
import com.vinhnq.api.pro.domain.WeekUpgrade;
import com.vinhnq.api.pro.domain.Promo;
import com.vinhnq.api.pro.web.Views.ComboBody;
import com.vinhnq.api.pro.web.Views.OrderBody;
import com.vinhnq.api.pro.web.Views.RequestBody;
import com.vinhnq.api.shared.domain.NotFoundException;
import com.vinhnq.api.shared.security.SessionUser;
import com.vinhnq.api.user.application.CurrentUser;
import com.vinhnq.api.user.domain.AppUser;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Locale;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** The signed-in member's side of Pro: status, the free request, and VietQR orders. */
@RestController
@Tag(name = "Pro", description = "Pro status, requests and payments of the signed-in user")
@RequestMapping("/api/pro")
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class ProController {

	private final CurrentUser currentUser;

	private final EntitlementService entitlements;

	private final ProRequestService requests;

	private final PaymentService payments;

	private final ProAccess access;

	private final TrialService trials;

	private final MaxLaunchService maxLaunch;

	private final ProStatusQuery statusQuery;

	private final com.vinhnq.api.shared.ratelimit.RateLimiter rateLimiter;

	/** Picking plans creates orders; 20 per member per 10 minutes is far above real use (Redis token bucket). */
	static final com.vinhnq.api.shared.ratelimit.RateLimiter.Limit ORDER_LIMIT = new com.vinhnq.api.shared.ratelimit.RateLimiter.Limit(
			"order", 20, java.time.Duration.ofMinutes(10));

	private final Entitlements features;

	private final com.vinhnq.api.pro.application.CheckoutSignals signals;

	private final com.vinhnq.api.pro.application.SiteProof proof;

	record EntitlementBody(String source, Instant expiresAt) {
	}

	/**
	 * The promo on a plan while it applies. {@code endsAt}: its last day (local date, inclusive); {@code until}: the
	 * moment it ends (00:00 VN the day after), for countdowns; null = no end. {@code limited} false: no slot limit, so
	 * pages show the countdown instead of "còn N suất".
	 */
	record PromoBody(int priceVnd, int remaining, LocalDate endsAt, LocalDate startsOn, Instant until,
			boolean limited, boolean personal) {

		static PromoBody of(Promo promo, java.time.ZoneId zone) {
			return new PromoBody(promo.priceVnd(), promo.remaining(), promo.endsOn(), promo.startsOn(),
					promo.endsAt(zone), promo.limited(), false);
		}

		/** The trial-expiry offer shown as this member's promo on its plan ({@code personal}: only for them). */
		static PromoBody of(ExpiryOffer offer, java.time.ZoneId zone) {
			return new PromoBody(ExpiryOffer.PRICE_VND, 1, LocalDate.ofInstant(offer.offerEndsAt().minusMillis(1), zone),
					null, offer.offerEndsAt(), false, true);
		}

	}

	/**
	 * The trial-expiry offer ({@link ExpiryOffer}): {@code stage} REMINDER (free Pro ends at {@code proEndsAt}, within 2
	 * days) or OFFER ({@code planCode} at {@code priceVnd} instead of {@code regularVnd} until {@code offerEndsAt}).
	 */
	record ExpiryOfferBody(String stage, Instant proEndsAt, Instant offerEndsAt, String planCode, int priceVnd,
			Integer regularVnd) {
	}

	/**
	 * {@code lifetime}: Pro with no end date ({@code months} is then meaningless). {@code days} > 0: the plan lasts that
	 * many days and {@code months} is 0. {@code bonusMonths}: extra months an order of this plan gets if paid now
	 * (launch week), 0 = none.
	 */
	record PlanBody(String code, String name, int priceVnd, int months, int days, PromoBody promo, boolean lifetime,
			int bonusMonths, String tier, MaxDiscountBody maxDiscount, KeepBody keep, CreditBody credit,
			Integer weekCreditVnd) {

		PlanBody(String code, String name, int priceVnd, int months, int days, PromoBody promo, boolean lifetime,
				int bonusMonths, String tier, MaxDiscountBody maxDiscount, KeepBody keep, CreditBody credit) {
			this(code, name, priceVnd, months, days, promo, lifetime, bonusMonths, tier, maxDiscount, keep, credit, null);
		}

	}

	/**
	 * Real numbers (SiteProof, cached 10 minutes), each null below 20: active members, answers the AI graded and
	 * exercises / labs passed in the last 7 days, members who ever paid.
	 */
	record ProofBody(Integer members, Integer gradedThisWeek, Integer passedThisWeek, Integer paidMembers) {

		static ProofBody of(com.vinhnq.api.pro.application.SiteProof.Stats s) {
			return new ProofBody(s.members(), s.gradedThisWeek(), s.passedThisWeek(), s.paidMembers());
		}

	}

	/**
	 * Paid Pro credited to this Max plan (owner decision 12/12/2026, {@code MaxCredit}): {@code days} of paid Pro worth
	 * {@code valueVnd}; {@code usedVnd} of it comes off {@code priceVnd} (the Max price after its best discount), so the
	 * member pays {@code payVnd}; {@code forfeitedVnd} is lost to the minimum price ("phần dư không hoàn"). The credited
	 * Pro is used up when the order is paid. {@code combo}: some of it is the Pro portion of a Pro + notebooks combo
	 * (the notebooks stay). Null when there is nothing to credit (no paid Pro, lifetime Pro, Pro plans).
	 */
	record CreditBody(long days, int valueVnd, int priceVnd, int usedVnd, int payVnd, int forfeitedVnd,
			boolean combo) {

		static CreditBody of(PaymentService.MaxUpgrade u) {
			if (u == null || u.credit().isEmpty()) {
				return null;
			}
			return new CreditBody(u.credit().days(), u.credit().valueVnd(), u.priceVnd(), u.usedVnd(), u.payVnd(),
					u.credit().valueVnd() - u.usedVnd(), u.credit().fromCombo());
		}

	}

	/**
	 * A Max plan's price without typing a code: {@code kind} launch (the launch offer, until {@code endsAt}) or
	 * lifetime (lifetime-Pro members, no end). Null when neither applies.
	 */
	record MaxDiscountBody(String kind, int priceVnd, Integer percentOff, Instant endsAt) {

		static MaxDiscountBody of(PaymentService.MaxDiscount d) {
			return new MaxDiscountBody(d.kind(), d.priceVnd(), d.percentOff(), d.endsAt());
		}

	}

	/**
	 * Buying this Max plan now keeps the member's Pro: {@code days} of it ({@code lifetime}: lifetime Pro) resume at
	 * {@code resumesAt}, when this Max would end. Null when there is no Pro to keep (or for Pro plans).
	 */
	record KeepBody(long days, boolean lifetime, Instant resumesAt) {
	}

	/**
	 * The member's Max now: active until {@code until}; then Pro for {@code proDays} more days until {@code proUntil}
	 * ({@code proLifetime}: lifetime Pro resumes). Null when Max is not active.
	 */
	record MaxBody(Instant until, boolean proAfter, long proDays, Instant proUntil, boolean proLifetime) {
	}

	/**
	 * {@code trial}: today's Pro trial of a member without Pro (null for Pro and staff). {@code lifetime}: the member's
	 * own Pro has no end date, so checkout is closed for them ("Bạn đã có Pro trọn đời").
	 * {@code combo}: Pro 3 months + every notebook in one order, when this member may buy it (null otherwise).
	 * {@code paidThisWeek}: members who paid for Pro in the last 7 days (null below 3, see CheckoutSignals);
	 * {@code interviewSoon}: the member's prep plan has an interview within 10 days (badge on the 7-day plan only).
	 */
	record StatusResponse(String tier, boolean bypass, EntitlementBody entitlement, RequestBody request,
			List<PlanBody> plans, boolean paymentsEnabled, boolean autoConfirm, OrderBody order, TrialBody trial,
			boolean lifetime, MaxBody max, boolean maxVisible, ComboBody combo, Integer paidThisWeek,
			boolean interviewSoon, ExpiryOfferBody expiryOffer, boolean neverPaid, ProofBody proof) {
	}

	record CountBody(int used, int limit, int remaining) {

		static CountBody of(TrialUsage.Count count) {
			return new CountBody(count.used(), count.limit(), count.remaining());
		}

	}

	record TrialBody(CountBody answers, CountBody code, CountBody mock, CountBody posts, Instant resetAt) {

		static TrialBody of(TrialUsage usage) {
			return usage == null ? null : new TrialBody(CountBody.of(usage.answers()), CountBody.of(usage.code()),
					CountBody.of(usage.mocks()), CountBody.of(usage.posts()), usage.resetAt());
		}

	}

	/** {@code pro}: no trial needed; otherwise the mock trial was granted (or already used today, then free again). */
	record MockTrialBody(boolean pro, int used, int limit, int remaining, Instant resetAt) {
	}

	/**
	 * {@code paidThisWeek}: members who paid for Pro in the last 7 days, null below 3 (CheckoutSignals).
	 * {@code trial}: the free member's daily Pro trial (config), quoted by the guest paywall. {@code combo}: the Pro +
	 * notebooks combo once notebooks are open to everyone (null otherwise). {@code deals}: plans that cost less at checkout
	 * because the site applies a public voucher by itself, with the end of that price.
	 */
	record PlansResponse(List<PlanBody> plans, boolean paymentsEnabled, TrialAllowance trial, ComboBody combo,
			Integer paidThisWeek, ProofBody proof, List<PaymentService.AutoDeal> deals) {
	}

	/**
	 * Public price list for the /pro comparison page (guests included): plan names, prices, the launch promo and the
	 * free member's daily Pro trial. Nothing about the caller, so it needs no session; no-store because the promo's
	 * remaining count changes with each sale.
	 */
	@GetMapping("/plans")
	ResponseEntity<PlansResponse> plans(@AuthenticationPrincipal SessionUser principal,
			@RequestParam(required = false) String locale,
			@RequestHeader(name = HttpHeaders.ACCEPT_LANGUAGE, required = false) String acceptLanguage) {
		String lang = Views.locale(locale, acceptLanguage);
		LocalDate today = payments.today();
		// Nhân sự (xem trước) thấy cả gói Max khi Max chưa ra mắt; khách và thành viên dùng danh sách công khai (cache).
		List<PlanOffer> offers = principal != null && !maxLaunch.launched() && maxLaunch.visibleTo(principal.id())
				? payments.offers() : payments.publicOffers();
		Instant now = payments.now();
		List<PaymentService.AutoDeal> deals = (principal == null ? payments.publicAutoDeals()
				: payments.autoDeals(principal.id())).stream().filter(d -> d.runs(now)).toList();
		return noStore(new PlansResponse(offers.stream()
			.map(o -> planBody(o, lang, today, payments.zone(), payments.launchDiscount(o.plan()).orElse(null), null, null))
			.toList(), payments.paymentsEnabled(), trials.allowance(),
				payments.publicCombo().map(c -> ComboBody.of(c, lang)).orElse(null), signals.paidThisWeek(),
				ProofBody.of(proof.stats()), deals));
	}

	@GetMapping("/status")
	ResponseEntity<StatusResponse> status(@AuthenticationPrincipal SessionUser principal,
			@RequestParam(required = false) String locale,
			@RequestHeader(name = HttpHeaders.ACCEPT_LANGUAGE, required = false) String acceptLanguage) {
		String lang = Views.locale(locale, acceptLanguage);
		AppUser user = currentUser.of(principal);
		// An open Max order priced with a Pro credit that no longer matches the member's Pro is replaced first (a write,
		// in its own transaction, before the read-only snapshot below).
		payments.repriceMaxOrder(user);
		ProStatusQuery.Snapshot s = statusQuery.load(user.id());
		ProStatus status = s.status();
		AccessTimeline timeline = s.timeline();
		java.util.Map<String, PaymentService.MaxUpgrade> upgrades = s.upgrades();
		ExpiryOffer expiry = s.expiryOffer();
		List<PlanBody> plans = s.offers()
			.stream()
			.map(o -> planBody(o, lang, s.today(), payments.zone(), s.discounts().get(o.plan().code()),
					keep(upgrades.get(o.plan().code())), CreditBody.of(upgrades.get(o.plan().code()))))
			.map(p -> withExpiryOffer(p, expiry))
			.map(p -> withWeekCredit(p, s.weekUpgrades().get(p.code())))
			.toList();
		Integer offerRegular = plans.stream().filter(p -> p.code().equals(ExpiryOffer.PLAN)).findFirst()
			.map(PlanBody::priceVnd).orElse(null);
		ExpiryOfferBody expiryBody = expiry == null ? null : new ExpiryOfferBody(expiry.stage().name(),
				expiry.proEndsAt(), expiry.offerEndsAt(), ExpiryOffer.PLAN, ExpiryOffer.PRICE_VND, offerRegular);
		OrderBody order = s.current() == null ? null : view(s.current(), lang);
		EntitlementBody entitlement = status.source() == null ? null
				: new EntitlementBody(status.source().name(), status.expiresAt());
		TrialBody trial = s.trial() == null ? null : TrialBody.of(s.trial());
		MaxBody max = timeline.max() ? new MaxBody(timeline.maxUntil(), timeline.proAfterMax(),
				timeline.frozenProDays(), timeline.proAfterMaxUntil(), timeline.proAfterMaxLifetime()) : null;
		return noStore(new StatusResponse(status.tier().name(), status.bypass(), entitlement,
				s.latestRequest() == null ? null : RequestBody.of(s.latestRequest()), plans, s.paymentsEnabled(),
				s.autoConfirm(), order, trial, timeline.proLifetime(), max, s.maxLaunchVisible(),
				s.combo() == null ? null : ComboBody.of(s.combo(), lang), signals.paidThisWeek(),
				signals.interviewSoon(user.id()), expiryBody, s.neverPaid(), ProofBody.of(proof.stats())));
	}

	/**
	 * Starts a timed mock interview: Pro passes; a member without Pro spends today's mock trial (starting again the same
	 * day is free) and may then reveal a few Pro answers inside it. 403 pro_required once today's trial is used.
	 */
	@PostMapping("/trial/mock")
	ResponseEntity<MockTrialBody> startMock(@AuthenticationPrincipal SessionUser principal) {
		TrialOutcome outcome = access.requireProOrTrial(principal, TrialKind.MOCK, "mock");
		return noStore(new MockTrialBody(outcome.pro(), outcome.used(), outcome.limit(), outcome.remaining(),
				outcome.resetAt()));
	}

	private static PlanBody planBody(PlanOffer offer, String lang, LocalDate today, java.time.ZoneId zone,
			PaymentService.MaxDiscount discount, KeepBody keep, CreditBody credit) {
		Plan p = offer.plan();
		PromoBody promo = offer.activePromo(today).map(pr -> PromoBody.of(pr, zone)).orElse(null);
		return new PlanBody(p.code(), p.name(lang), p.priceVnd(), p.months(), p.days(), promo, p.lifetime(),
				offer.bonusMonths(), p.tier().name(), discount == null ? null : MaxDiscountBody.of(discount), keep,
				credit);
	}

	/**
	 * The plan of the trial-expiry offer while it runs shows the offer as its promo, when it is lower than the site
	 * promo on that plan (the server prices the order the same way: one discount, the lowest).
	 */
	private PlanBody withExpiryOffer(PlanBody plan, ExpiryOffer offer) {
		if (offer == null || !offer.isOffer() || !plan.code().equals(ExpiryOffer.PLAN)
				|| ExpiryOffer.PRICE_VND >= plan.priceVnd()
				|| (plan.promo() != null && plan.promo().priceVnd() <= ExpiryOffer.PRICE_VND)) {
			return plan;
		}
		return new PlanBody(plan.code(), plan.name(), plan.priceVnd(), plan.months(), plan.days(),
				PromoBody.of(offer, payments.zone()), plan.lifetime(), plan.bonusMonths(), plan.tier(),
				plan.maxDiscount(), plan.keep(), plan.credit());
	}

	/**
	 * A plan the member's 7-day credit lowers ({@link WeekUpgrade}): shown as their own promo (the credited price, until
	 * the window ends) plus {@code weekCreditVnd}, when it beats every other discount on that plan, as the server prices
	 * the order (one discount, the lowest).
	 */
	private PlanBody withWeekCredit(PlanBody plan, WeekUpgrade week) {
		if (week == null) {
			return plan;
		}
		int price = week.priceFor(plan.priceVnd());
		int best = plan.promo() != null ? Math.min(plan.promo().priceVnd(), plan.priceVnd()) : plan.priceVnd();
		if (price >= best) {
			return plan;
		}
		PromoBody promo = new PromoBody(price, 1, LocalDate.ofInstant(week.until().minusMillis(1), payments.zone()), null,
				week.until(), false, true);
		return new PlanBody(plan.code(), plan.name(), plan.priceVnd(), plan.months(), plan.days(), promo,
				plan.lifetime(), plan.bonusMonths(), plan.tier(), plan.maxDiscount(), plan.keep(), plan.credit(),
				plan.priceVnd() - price);
	}

	/** The unpaid Pro kept while this Max runs (credited paid Pro is used up, so it is not counted). */
	private static KeepBody keep(PaymentService.MaxUpgrade upgrade) {
		AccessTimeline.Keep keep = upgrade == null ? null : upgrade.keep();
		return keep == null ? null : new KeepBody(keep.days(), keep.lifetime(), keep.resumesAt());
	}

	/**
	 * May the member open this Max-only item, and how ({@link Entitlements#canUse}: spends nothing)? For the web's
	 * locks and "N lượt thử còn lại" notes; the module serving the item calls {@code start} itself.
	 */
	@GetMapping("/features/{feature}")
	ResponseEntity<FeatureBody> feature(@AuthenticationPrincipal SessionUser principal, @PathVariable String feature,
			@RequestParam String item) {
		Feature f;
		try {
			f = Feature.valueOf(feature.toUpperCase(Locale.ROOT).replace('-', '_'));
		}
		catch (IllegalArgumentException ex) {
			throw new NotFoundException("Unknown feature " + feature);
		}
		FeatureAccess a = features.canUse(currentUser.of(principal).id(), f, item);
		return noStore(new FeatureBody(a.allowed(), a.readOnly(), a.reason().name(), a.trialsUsed(), a.trialsLimit(),
				a.trialsLeft()));
	}

	record FeatureBody(boolean allowed, boolean readOnly, String reason, int trialsUsed, int trialsLimit,
			int trialsLeft) {
	}

	record NewRequest(@Size(max = 500) String goal, @Size(max = 300) String profileUrl,
			@Pattern(regexp = "vi|en") String locale) {
	}

	@PostMapping("/requests")
	@ResponseStatus(HttpStatus.CREATED)
	RequestBody request(@AuthenticationPrincipal SessionUser principal,
			@Valid @org.springframework.web.bind.annotation.RequestBody(required = false) NewRequest body) {
		NewRequest b = body == null ? new NewRequest(null, null, null) : body;
		AppUser user = currentUser.of(principal);
		return RequestBody.of(requests.submit(user, b.goal(), b.profileUrl(), b.locale() == null ? user.locale() : b.locale()));
	}

	@DeleteMapping("/requests/current")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void cancelRequest(@AuthenticationPrincipal SessionUser principal) {
		requests.cancel(currentUser.of(principal));
	}

	record NewOrder(String plan, @Pattern(regexp = "vi|en") String locale, @Size(max = 32) String voucher) {
	}

	/** {@code applied}: voucher, promo or none; {@code error}: voucher_plan when the voucher does not cover the plan. */
	record QuotePlan(String plan, int regularVnd, Integer promoVnd, Integer voucherVnd, int finalVnd, String applied,
			String error) {
	}

	record QuoteResponse(String code, List<QuotePlan> plans) {
	}

	/** The checkout "Mã giảm giá" box: what each plan costs with this voucher. Creates nothing. */
	@GetMapping("/vouchers/{code}")
	ResponseEntity<QuoteResponse> voucher(@AuthenticationPrincipal SessionUser principal, @PathVariable String code) {
		List<QuotePlan> plans = payments.quote(currentUser.of(principal), code).stream()
			.map(q -> new QuotePlan(q.plan().code(), q.price().regularVnd(), q.price().promoVnd(),
					q.price().voucherVnd(), q.price().finalVnd(), q.price().applied().name().toLowerCase(Locale.ROOT),
					q.error()))
			.toList();
		return noStore(new QuoteResponse(code.strip().toUpperCase(Locale.ROOT), plans));
	}

	@PostMapping("/orders")
	ResponseEntity<OrderBody> order(@AuthenticationPrincipal SessionUser principal,
			@Valid @org.springframework.web.bind.annotation.RequestBody NewOrder body,
			@RequestHeader(name = HttpHeaders.ACCEPT_LANGUAGE, required = false) String acceptLanguage) {
		rateLimiter.require(ORDER_LIMIT, String.valueOf(principal.id()));
		PaymentService.Created created = payments.createOrder(currentUser.of(principal), body.plan(), body.voucher());
		OrderBody view = view(created.order(), Views.locale(body.locale(), acceptLanguage));
		return ResponseEntity.status(created.isNew() ? HttpStatus.CREATED : HttpStatus.OK)
			.header(HttpHeaders.CACHE_CONTROL, "no-store")
			.body(view);
	}

	/**
	 * The member's order history (newest first, at most {@link PaymentService#HISTORY_LIMIT}): paid, open and
	 * cancelled orders; replaced and expired ones are left out. Open orders carry their QR ("Thanh toán tiếp").
	 */
	@GetMapping("/orders")
	ResponseEntity<List<OrderBody>> orders(@AuthenticationPrincipal SessionUser principal,
			@RequestParam(required = false) String locale,
			@RequestHeader(name = HttpHeaders.ACCEPT_LANGUAGE, required = false) String acceptLanguage) {
		String lang = Views.locale(locale, acceptLanguage);
		return noStore(payments.history(currentUser.of(principal).id()).stream().map(o -> view(o, lang)).toList());
	}

	@GetMapping("/orders/current")
	ResponseEntity<OrderBody> current(@AuthenticationPrincipal SessionUser principal,
			@RequestParam(required = false) String locale,
			@RequestHeader(name = HttpHeaders.ACCEPT_LANGUAGE, required = false) String acceptLanguage) {
		AppUser user = currentUser.of(principal);
		payments.repriceMaxOrder(user);
		PaymentOrder order = payments.current(user.id())
			.orElseThrow(() -> new NotFoundException("No open order"));
		return noStore(view(order, Views.locale(locale, acceptLanguage)));
	}

	@PostMapping("/orders/{code}/claim")
	OrderBody claim(@AuthenticationPrincipal SessionUser principal, @PathVariable String code,
			@RequestParam(required = false) String locale,
			@RequestHeader(name = HttpHeaders.ACCEPT_LANGUAGE, required = false) String acceptLanguage) {
		return view(payments.claim(currentUser.of(principal), code), Views.locale(locale, acceptLanguage));
	}

	@PostMapping("/orders/{code}/cancel")
	OrderBody cancel(@AuthenticationPrincipal SessionUser principal, @PathVariable String code,
			@RequestHeader(name = HttpHeaders.ACCEPT_LANGUAGE, required = false) String acceptLanguage) {
		return view(payments.cancelOwn(currentUser.of(principal), code), Views.locale(null, acceptLanguage));
	}

	private OrderBody view(PaymentOrder order, String lang) {
		return OrderBody.of(order, payments.plan(order.planCode()).orElse(null), lang, payments);
	}

	private static <T> ResponseEntity<T> noStore(T body) {
		return ResponseEntity.ok().header(HttpHeaders.CACHE_CONTROL, "no-store").body(body);
	}

}
