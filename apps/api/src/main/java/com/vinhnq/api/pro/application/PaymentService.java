package com.vinhnq.api.pro.application;

import com.vinhnq.api.audit.application.AuditService;
import com.vinhnq.api.pro.domain.AdminOrder;
import com.vinhnq.api.pro.domain.KeysetPage;
import com.vinhnq.api.pro.domain.LaunchBonus;
import com.vinhnq.api.pro.domain.MemoCode;
import com.vinhnq.api.pro.domain.OrderStatus;
import com.vinhnq.api.pro.domain.PaymentOrder;
import com.vinhnq.api.pro.domain.Plan;
import com.vinhnq.api.pro.domain.Price;
import com.vinhnq.api.pro.domain.ProException;
import com.vinhnq.api.pro.domain.ProOrderClaimed;
import com.vinhnq.api.pro.domain.ProOrderCreated;
import com.vinhnq.api.pro.domain.ProOrderPaid;
import com.vinhnq.api.pro.domain.ProRules;
import com.vinhnq.api.pro.domain.Promo;
import com.vinhnq.api.pro.domain.VietQrPayload;
import com.vinhnq.api.pro.domain.Voucher;
import com.vinhnq.api.pro.persistence.EntitlementRepository;
import com.vinhnq.api.pro.persistence.PaymentRepository;
import com.vinhnq.api.pro.persistence.VoucherRepository;
import com.vinhnq.api.rbac.domain.Actor;
import com.vinhnq.api.rbac.domain.Permission;
import com.vinhnq.api.rbac.domain.RbacPolicy;
import com.vinhnq.api.shared.domain.ConflictException;
import com.vinhnq.api.shared.domain.InvalidInputException;
import com.vinhnq.api.shared.domain.NotFoundException;
import com.vinhnq.api.user.application.UserService;
import com.vinhnq.api.user.domain.AppUser;
import io.micrometer.observation.annotation.Observed;
import java.security.SecureRandom;
import java.time.Instant;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import lombok.extern.slf4j.Slf4j;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Paid Pro over VietQR with manual confirmation: a member creates an order (memo code, fixed amount, 24 h), pays
 * by scanning the dynamic QR, says "I've paid", and an admin confirms once the money is in, which grants a PAYMENT
 * entitlement that extends any current Pro period.
 */
@Service
@Slf4j
public class PaymentService implements PaymentConfirmation {

	private final PaymentRepository payments;

	private final VoucherRepository vouchers;

	private final EntitlementRepository locks;

	private final EntitlementService entitlements;

	private final UserService users;

	private final AuditService audit;

	private final ProProperties properties;

	private final ApplicationEventPublisher events;

	private final java.time.Clock clock;

	/** The launch-week bonus ({@link LaunchBonus}) is on; off in the shared test profile so other tests never see it. */
	private final boolean launchBonus;

	private final SecureRandom random = new SecureRandom();

	private final String basePayload;

	PaymentService(PaymentRepository payments, VoucherRepository vouchers, EntitlementRepository locks,
			EntitlementService entitlements, UserService users, AuditService audit, ProProperties properties,
			ApplicationEventPublisher events, java.time.Clock clock,
			@org.springframework.beans.factory.annotation.Value("${app.pro.launch-bonus:true}") boolean launchBonus) {
		this.clock = clock;
		this.launchBonus = launchBonus;
		this.payments = payments;
		this.vouchers = vouchers;
		this.locks = locks;
		this.entitlements = entitlements;
		this.users = users;
		this.audit = audit;
		this.properties = properties;
		this.events = events;
		this.basePayload = validBase(properties.vietqrBasePayload());
	}

	private static String validBase(String payload) {
		if (payload == null) {
			log.info("VIETQR_BASE_PAYLOAD is not set: Pro checkout is closed");
			return null;
		}
		try {
			VietQrPayload.parse(payload);
			return payload;
		}
		catch (IllegalArgumentException ex) {
			log.warn("VIETQR_BASE_PAYLOAD is not a valid VietQR payload ({}): Pro checkout is closed", ex.getMessage());
			return null;
		}
	}

	public boolean paymentsEnabled() {
		return basePayload != null;
	}

	/** A bank feed (SePay) confirms transfers by itself: checkout tells the buyer Pro opens within a minute. */
	public boolean autoConfirm() {
		return paymentsEnabled() && properties.sepayApiKey() != null;
	}

	public String accountName() {
		return properties.vietqrAccountName();
	}

	/** The QR payload of an open order; null when the order is closed or payments are off. */
	public String qrPayload(PaymentOrder order) {
		if (basePayload == null || !order.status().isOpen()) {
			return null;
		}
		return VietQrPayload.forOrder(basePayload, order.amountVnd(), order.code());
	}

	/** {@code bonusMonths}: extra months a 3-month order gets during the launch week (0 = none). */
	public record PlanOffer(Plan plan, Promo promo, int bonusMonths) {

		/** The promo for this plan, when it applies today. */
		public Optional<Promo> activePromo(LocalDate today) {
			return promo != null && promo.appliesTo(plan.code(), today) ? Optional.of(promo) : Optional.empty();
		}

	}

	/** Cache of the public price list ({@code GET /api/pro/plans}). */
	public static final String PLANS_CACHE = "pro-plans";

	/**
	 * Public price list for guests (cached, ≤ 60 s): plans, prices and the launch promo with its remaining slots.
	 * Evicted by plan / promo edits and order confirmations. Checkout never reads it: {@link #offers()} prices live.
	 */
	@Cacheable(cacheNames = PLANS_CACHE, key = "'offers'")
	@Transactional(readOnly = true)
	public List<PlanOffer> publicOffers() {
		return offers();
	}

	@Transactional(readOnly = true)
	public List<PlanOffer> offers() {
		Promo promo = payments.promo();
		Instant now = clock.instant();
		return payments.plans(now)
			.stream()
			.filter(p -> p.onSale(now))
			.map(p -> new PlanOffer(p, promo, launchBonus ? LaunchBonus.offeredFor(p.code(), now) : 0))
			.toList();
	}

	public LocalDate today() {
		return LocalDate.ofInstant(clock.instant(), properties.dayZone());
	}

	/** The time checkout prices with (the injected clock: tests move it across a price switch). */
	public Instant now() {
		return clock.instant();
	}

	@Transactional(readOnly = true)
	public Optional<PaymentOrder> current(long userId) {
		return payments.openFor(userId).filter(o -> o.status() != OrderStatus.PENDING || o.expiresAt().isAfter(clock.instant()));
	}

	public record Created(PaymentOrder order, boolean isNew) {
	}

	@Transactional
	public Created createOrder(AppUser user, String planCode) {
		return createOrder(user, planCode, null);
	}

	/**
	 * A new order priced live: the regular price, the promo or the voucher, whichever is lowest (they never stack).
	 * An open order for the same plan is kept when no voucher is given, or when it already has the same voucher and
	 * price; otherwise it is replaced. An order of this plan replaced earlier (same price and voucher, still valid)
	 * opens again instead of a new code.
	 *
	 * @param rawVoucher optional voucher code (any case)
	 * @throws ProException voucher_invalid (404), voucher_expired / voucher_used_up / voucher_plan (422)
	 */
	@Transactional
	public Created createOrder(AppUser user, String planCode, String rawVoucher) {
		// Quản trị viên đã xem được mọi nội dung Pro nhưng vẫn được tạo đơn để thử trang thanh toán (rồi huỷ).
		// Ưu đãi chỉ trừ suất khi đơn được xác nhận, nên đơn thử không làm mất suất.
		if (!paymentsEnabled()) {
			throw new ProException(503, "payments_disabled", "Payments are closed for now");
		}
		Plan plan = payments.plan(planCode == null ? "" : planCode, clock.instant())
			.filter(p -> p.onSale(clock.instant()))
			.orElseThrow(() -> new InvalidInputException("Unknown plan " + planCode));
		String voucherCode = Voucher.normalize(rawVoucher);
		locks.lockUser(user.id());
		if (entitlements.hasLifetime(user.id())) {
			// Pro trọn đời không hết hạn: mua thêm gói nào cũng không thêm được gì.
			throw new ProException(409, "already_lifetime", "Bạn đã có Pro trọn đời");
		}
		Instant now = clock.instant();
		payments.expireDue(now);
		Optional<Voucher> voucher = voucherCode == null ? Optional.empty()
				: Optional.of(usableVoucher(voucherCode, plan, user.id(), now, true));
		payments.lockPromo();
		Promo promo = payments.promo();
		Price price = price(plan, promo, voucher.orElse(null));
		boolean isPromo = price.applied() == Price.Applied.PROMO;
		String appliedVoucher = price.applied() == Price.Applied.VOUCHER ? voucherCode : null;
		Optional<PaymentOrder> open = payments.openFor(user.id());
		if (open.isPresent()) {
			PaymentOrder existing = open.get();
			if (existing.status() == OrderStatus.PAID_CLAIMED) {
				throw new ProException(409, "order_open", "Your last order is waiting for confirmation");
			}
			boolean samePlan = existing.planCode().equals(plan.code());
			if (samePlan && (voucherCode == null || (java.util.Objects.equals(existing.voucherCode(), appliedVoucher)
					&& existing.amountVnd() == price.finalVnd()))) {
				return new Created(existing, false);
			}
			payments.cancel(existing.id(), user.id(), "replaced", now);
		}
		int amount = price.finalVnd();
		// Checkout creates the order as soon as a plan is picked: switching back reuses that plan's code (one memo
		// per member, plan and price for the order's validity) instead of minting a new one each click.
		Optional<String> reopened = payments.reopenReplaced(user.id(), plan.code(), amount, appliedVoucher, now);
		if (reopened.isPresent()) {
			return new Created(payments.findByCode(reopened.get()).orElseThrow(), false);
		}
		Instant expiresAt = now.plus(properties.orderTtl());
		for (int attempt = 0; attempt < 10; attempt++) {
			String code = MemoCode.generate(random);
			Optional<Long> id = payments.insertOrder(code, user.id(), plan.code(), amount, plan.priceVnd(),
					plan.months(), plan.days(), isPromo, expiresAt, appliedVoucher);
			if (id.isPresent()) {
				events.publishEvent(new ProOrderCreated(user.id(), code, plan.code(), isPromo));
				return new Created(payments.findByCode(code).orElseThrow(), true);
			}
		}
		throw new IllegalStateException("Could not allocate an order code");
	}

	/** Checkout voucher checks allowed per member in {@link #VOUCHER_CHECK_WINDOW}. */
	public static final int VOUCHER_CHECKS = 10;

	public static final java.time.Duration VOUCHER_CHECK_WINDOW = java.time.Duration.ofMinutes(10);

	/** Voucher-check rows older than a day go (they only feed the 10-minute limit). */
	@Transactional
	public int purgeVoucherChecks() {
		return vouchers.purgeChecks(clock.instant().minus(java.time.Duration.ofDays(1)));
	}

	/** One plan's price for a member who entered a voucher: per plan, the voucher price or why it does not apply. */
	public record Quote(Plan plan, Price price, String error) {
	}

	/**
	 * Prices every active plan with {@code rawVoucher} (the checkout "Mã giảm giá" box), without creating anything.
	 *
	 * @throws ProException 429 rate_limited past {@link #VOUCHER_CHECKS} checks in {@link #VOUCHER_CHECK_WINDOW}
	 * (stops code guessing); voucher_invalid / voucher_expired / voucher_used_up, or voucher_plan when it covers no
	 * active plan
	 */
	@Transactional(noRollbackFor = ProException.class)
	public List<Quote> quote(AppUser user, String rawVoucher) {
		Instant now = clock.instant();
		if (vouchers.recordCheck(user.id(), now.minus(VOUCHER_CHECK_WINDOW)) > VOUCHER_CHECKS) {
			throw new ProException(429, "rate_limited", "Too many voucher checks; try again in a few minutes");
		}
		String code = Voucher.normalize(rawVoucher);
		if (code == null || !Voucher.CODE.matcher(code).matches()) {
			throw Voucher.exception(Voucher.INVALID);
		}
		Voucher voucher = usableVoucher(code, null, user.id(), clock.instant(), false);
		Promo promo = payments.promo();
		Instant at = clock.instant();
		List<Quote> quotes = payments.plans(at).stream().filter(p -> p.onSale(at)).map(plan -> voucher.coversPlan(plan)
				? new Quote(plan, price(plan, promo, voucher), null)
				: new Quote(plan, price(plan, promo, null), Voucher.WRONG_PLAN)).toList();
		if (quotes.stream().allMatch(q -> q.error() != null)) {
			throw Voucher.exception(Voucher.WRONG_PLAN);
		}
		return quotes;
	}

	private Price price(Plan plan, Promo promo, Voucher voucher) {
		Integer promoPrice = promo.appliesTo(plan.code(), today()) ? promo.priceVnd() : null;
		return Price.of(plan.priceVnd(), promoPrice, voucher == null ? null : voucher.priceFor(plan.priceVnd()));
	}

	/** @param plan the plan to check, or null to skip the plan check */
	private Voucher usableVoucher(String code, Plan plan, long userId, Instant now, boolean lock) {
		if (!Voucher.CODE.matcher(code).matches()) {
			throw Voucher.exception(Voucher.INVALID);
		}
		if (lock) {
			vouchers.lock(code);
		}
		Voucher voucher = vouchers.findByCode(code).orElseThrow(() -> Voucher.exception(Voucher.INVALID));
		String problem = voucher.problem(now, vouchers.userRedemptions(code, userId));
		if (problem == null && plan != null && !voucher.coversPlan(plan)) {
			problem = Voucher.WRONG_PLAN;
		}
		if (problem != null) {
			throw Voucher.exception(problem);
		}
		return voucher;
	}

	@Transactional
	public PaymentOrder claim(AppUser user, String code) {
		PaymentOrder order = owned(user, code);
		if (order.status() == OrderStatus.PAID_CLAIMED) {
			return order;
		}
		if (order.status() != OrderStatus.PENDING || !order.expiresAt().isAfter(clock.instant())) {
			throw new ProException(409, "not_open", "This order is no longer open");
		}
		payments.claim(order.id(), clock.instant());
		// The admin notice goes out after the commit (ProEventHandlers).
		events.publishEvent(new ProOrderClaimed(user.id(), order.code()));
		return payments.findByCode(order.code()).orElseThrow();
	}

	@Transactional
	public PaymentOrder cancelOwn(AppUser user, String code) {
		PaymentOrder order = owned(user, code);
		if (order.status() == OrderStatus.CANCELLED) {
			return order;
		}
		if (order.status() != OrderStatus.PENDING) {
			throw new ProException(409, "not_open", "Only an unpaid order can be cancelled");
		}
		payments.cancel(order.id(), user.id(), "cancelled by member", clock.instant());
		return payments.findByCode(order.code()).orElseThrow();
	}

	private PaymentOrder owned(AppUser user, String code) {
		return (MemoCode.isWellFormed(code) ? payments.findByCode(code) : Optional.<PaymentOrder>empty())
			.filter(o -> o.userId() == user.id())
			.orElseThrow(() -> new NotFoundException("No order " + code));
	}

	// --- admin ----------------------------------------------------------------------------------------------

	@Transactional(readOnly = true)
	public KeysetPage<AdminOrder> page(Actor actor, OrderStatus status, String q, String cursor) {
		RbacPolicy.require(actor, Permission.MEMBERS_APPROVE);
		return KeysetPage.of(payments.page(status, q, KeysetPage.idCursor(cursor), KeysetPage.SIZE + 1),
				KeysetPage.SIZE, o -> o.order().id());
	}

	/** Prefix of {@code provider_ref} for orders an admin confirmed by hand (the bank feed's ids never carry it). */
	public static final String MANUAL_REF_PREFIX = "manual:";

	/**
	 * Manual confirm: the admin must type the bank's transaction / reference id they saw for this transfer (4-100
	 * chars), stored as {@code provider_ref = manual:<ref>} and in the audit detail. Idempotent: confirming a
	 * confirmed order returns it unchanged (its ref is kept). A ref already used on another order: 409.
	 */
	@Transactional
	@CacheEvict(cacheNames = PLANS_CACHE, allEntries = true)
	@Observed(name = "pro.order.confirm", contextualName = "pro-order-confirm")
	public PaymentOrder confirm(Actor actor, String code, String bankRef) {
		RbacPolicy.require(actor, Permission.MEMBERS_APPROVE);
		String ref = bankRef == null ? "" : bankRef.strip();
		if (ref.length() < 4 || ref.length() > 100) {
			throw new InvalidInputException("bankRef must be 4-100 characters");
		}
		String providerRef = MANUAL_REF_PREFIX + ref;
		payments.findByProviderRef(providerRef).filter(o -> !o.code().equals(code)).ifPresent(o -> {
			throw new ConflictException("This bank reference already confirmed order " + o.code());
		});
		return confirm(code, actor.userId(), providerRef).order();
	}

	private record Confirmed(PaymentOrder order, boolean changed) {
	}

	private Confirmed confirm(String code, Long by, String providerRef) {
		// Voucher row before the order row, the same order as createOrder (no lock cycle between the two).
		payments.findByCode(code).map(PaymentOrder::voucherCode).ifPresent(vouchers::lock);
		PaymentOrder order = payments.lockByCode(code).orElseThrow(() -> new NotFoundException("No order " + code));
		if (order.status() == OrderStatus.CONFIRMED) {
			return new Confirmed(order, false);
		}
		if (order.status() == OrderStatus.CANCELLED) {
			throw new ConflictException("A cancelled order cannot be confirmed");
		}
		Instant now = clock.instant();
		boolean voucherOverCap = voucherOverCap(order);
		payments.confirm(order.id(), by, providerRef, now);
		boolean lifetime = payments.plan(order.planCode(), now).map(Plan::lifetime).orElse(false);
		Instant end;
		int bonus = 0;
		if (lifetime) {
			entitlements.grantLifetime(order.userId(), order.id(), by, "order " + order.code());
			end = null;
		}
		else {
			end = entitlements.grantPayment(order.userId(), order.months(), order.days(), order.id(), by,
					"order " + order.code());
			bonus = launchBonus ? LaunchBonus.earnedBy(order, now) : 0;
			if (bonus > 0 && payments.markBonus(order.id(), bonus)) {
				end = entitlements.grantBonusMonths(order.userId(), bonus, by, bonusNote(order));
			}
		}
		Map<String, Object> detail = new HashMap<>();
		detail.put("user", order.userId());
		detail.put("amountVnd", order.amountVnd());
		detail.put("plan", order.planCode());
		if (lifetime) {
			detail.put("lifetime", true);
		}
		if (order.voucherCode() != null) {
			detail.put("voucher", order.voucherCode());
		}
		if (voucherOverCap) {
			detail.put("voucherOverCap", true);
		}
		if (bonus > 0) {
			detail.put("bonusMonths", bonus);
		}
		if (providerRef != null) {
			detail.put("providerRef", providerRef);
		}
		audit.record(by, "pro.order.confirm", "payment_order:" + order.code(), detail);
		PaymentOrder confirmed = payments.findByCode(code).orElseThrow();
		// The "payment received" mail goes out after the commit (ProEventHandlers).
		events.publishEvent(new ProOrderPaid(order.userId(), order.code(), end));
		return new Confirmed(confirmed, true);
	}

	private static String bonusNote(PaymentOrder order) {
		return "launch bonus +" + LaunchBonus.MONTHS + " month (order " + order.code() + ")";
	}

	/**
	 * Catch-up of the launch bonus: 3-month orders paid in the launch week that were confirmed without it (before this
	 * feature shipped, or by an older image during a deploy) get it now. Idempotent: the order's bonus_months marker is
	 * set in the same transaction as the grant, and only from 0. No mail (those members already had theirs).
	 * @return the codes of the orders that got the bonus now
	 */
	@Transactional
	@Observed(name = "pro.order.launch-bonus", contextualName = "pro-order-launch-bonus")
	public List<String> backfillLaunchBonus() {
		List<String> granted = new java.util.ArrayList<>();
		if (!launchBonus) {
			return granted;
		}
		for (PaymentOrder order : payments.missingBonus(LaunchBonus.PLAN, LaunchBonus.FROM, LaunchBonus.UNTIL)) {
			if (!payments.markBonus(order.id(), LaunchBonus.MONTHS)) {
				continue;
			}
			entitlements.grantBonusMonths(order.userId(), LaunchBonus.MONTHS, null, bonusNote(order));
			audit.record(null, "pro.order.launch_bonus", "payment_order:" + order.code(),
					Map.of("user", order.userId(), "bonusMonths", LaunchBonus.MONTHS, "backfill", true));
			log.info("Launch bonus +{} month granted to user {} for order {} (id {})", LaunchBonus.MONTHS,
					order.userId(), order.code(), order.id());
			granted.add(order.code());
		}
		return granted;
	}

	/**
	 * maxRedemptions counts confirmed orders, and checkout only checks it when an order is created, so several open
	 * orders can carry the last slot. Re-checked here under the voucher's row lock: when the cap is already reached the
	 * order is still confirmed (the member paid the discounted amount; refusing or asking for the full price would be
	 * worse), but the overrun is logged and flagged ({@code voucherOverCap} in the audit detail) for the admin.
	 */
	private boolean voucherOverCap(PaymentOrder order) {
		if (order.voucherCode() == null) {
			return false;
		}
		Optional<Voucher> voucher = vouchers.findByCode(order.voucherCode());
		boolean over = voucher.isPresent() && voucher.get().maxRedemptions() != null
				&& voucher.get().redemptions() >= voucher.get().maxRedemptions();
		if (over) {
			log.warn("Order {} confirmed over the cap of voucher {} ({} of {} already redeemed)", order.code(),
					order.voucherCode(), voucher.get().redemptions(), voucher.get().maxRedemptions());
		}
		return over;
	}

	@Transactional
	public PaymentOrder cancel(Actor actor, String code, String rawReason) {
		RbacPolicy.require(actor, Permission.MEMBERS_APPROVE);
		String reason = ProRules.note(rawReason);
		if (reason == null) {
			throw new InvalidInputException("reason is required");
		}
		PaymentOrder order = payments.lockByCode(code).orElseThrow(() -> new NotFoundException("No order " + code));
		if (!order.status().isOpen()) {
			throw new ConflictException("Only an open order can be cancelled");
		}
		payments.cancel(order.id(), actor.userId(), reason, clock.instant());
		audit.record(actor.userId(), "pro.order.cancel", "payment_order:" + code,
				Map.of("user", order.userId(), "reason", reason));
		return payments.findByCode(code).orElseThrow();
	}

	@Transactional(readOnly = true)
	public List<Plan> plans(Actor actor) {
		RbacPolicy.require(actor, Permission.MEMBERS_APPROVE);
		return payments.plans(clock.instant());
	}

	@Transactional
	@CacheEvict(cacheNames = PLANS_CACHE, allEntries = true)
	public Plan updatePlan(Actor actor, String code, String nameVi, String nameEn, int priceVnd, int months,
			boolean active) {
		RbacPolicy.require(actor, Permission.MEMBERS_APPROVE);
		Plan current = payments.plan(code, clock.instant()).orElseThrow(() -> new NotFoundException("No plan " + code));
		// A day-based plan keeps its days (not editable here) and months 0, whatever the form sent.
		if (current.dayBased()) {
			months = 0;
		}
		Plan.validate(nameVi, nameEn, priceVnd, months, current.dayBased());
		if (!payments.updatePlan(code, nameVi.strip(), nameEn.strip(), priceVnd, months, active, actor.userId(),
				clock.instant())) {
			throw new NotFoundException("No plan " + code);
		}
		audit.record(actor.userId(), "pro.plan.update", "pro_plan:" + code,
				Map.of("priceVnd", priceVnd, "months", months, "active", active));
		return payments.plan(code, clock.instant()).orElseThrow();
	}

	@Transactional(readOnly = true)
	public Promo promo(Actor actor) {
		RbacPolicy.require(actor, Permission.MEMBERS_APPROVE);
		return payments.promo();
	}

	@Transactional
	@CacheEvict(cacheNames = PLANS_CACHE, allEntries = true)
	public Promo updatePromo(Actor actor, String planCode, int priceVnd, int cap, LocalDate endsOn, boolean active) {
		RbacPolicy.require(actor, Permission.MEMBERS_APPROVE);
		if (planCode == null || payments.plan(planCode, clock.instant()).isEmpty()) {
			throw new InvalidInputException("Unknown plan " + planCode);
		}
		if (priceVnd < Plan.MIN_PRICE || priceVnd > Plan.MAX_PRICE) {
			throw new InvalidInputException("priceVnd must be between " + Plan.MIN_PRICE + " and " + Plan.MAX_PRICE);
		}
		if (cap < 0 || cap > 1_000_000) {
			throw new InvalidInputException("cap must be between 0 and 1000000");
		}
		payments.updatePromo(planCode, priceVnd, cap, endsOn, active, actor.userId());
		Map<String, Object> detail = new HashMap<>();
		detail.put("plan", planCode);
		detail.put("priceVnd", priceVnd);
		detail.put("cap", cap);
		detail.put("active", active);
		if (endsOn != null) {
			detail.put("endsOn", endsOn.toString());
		}
		audit.record(actor.userId(), "pro.promo.update", "pro_promo:1", detail);
		return payments.promo();
	}

	// --- jobs and reconciliation ----------------------------------------------------------------------------

	@Transactional
	public int expireDue() {
		return payments.expireDue(clock.instant());
	}

	@Override
	@Transactional
	@CacheEvict(cacheNames = PLANS_CACHE, allEntries = true)
	@Observed(name = "pro.order.webhook", contextualName = "pro-order-webhook")
	public Result confirmTransfer(String memo, long amountVnd, String providerRef) {
		if (providerRef != null && payments.findByProviderRef(providerRef).isPresent()) {
			return Result.DUPLICATE;
		}
		String code = memo == null ? "" : findCode(memo);
		Optional<PaymentOrder> order = MemoCode.isWellFormed(code) ? payments.findByCode(code) : Optional.empty();
		if (order.isEmpty() || order.get().amountVnd() != amountVnd) {
			// Only the order code we found (if any): the memo is the payer's free text from their bank.
			log.warn("Unmatched transfer {} ({} VND, order code '{}')", providerRef, amountVnd, code);
			return Result.UNMATCHED;
		}
		if (order.get().status() == OrderStatus.CONFIRMED) {
			return Result.DUPLICATE;
		}
		if (order.get().status() == OrderStatus.CANCELLED) {
			return Result.UNMATCHED;
		}
		return confirm(code, null, providerRef).changed() ? Result.CONFIRMED : Result.DUPLICATE;
	}

	/** Banks prepend / append their own text to the memo: find our code anywhere in it. */
	static String findCode(String memo) {
		java.util.regex.Matcher m = java.util.regex.Pattern.compile("SR[" + MemoCode.ALPHABET + "]{5}")
			.matcher(memo.toUpperCase(java.util.Locale.ROOT));
		return m.find() ? m.group() : "";
	}

}
