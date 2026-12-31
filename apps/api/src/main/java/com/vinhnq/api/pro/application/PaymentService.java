package com.vinhnq.api.pro.application;

import com.vinhnq.api.audit.application.AuditService;
import com.vinhnq.api.pro.domain.AccessTimeline;
import com.vinhnq.api.pro.domain.AdminOrder;
import com.vinhnq.api.pro.domain.Entitlement;
import com.vinhnq.api.pro.domain.AlertKind;
import com.vinhnq.api.pro.domain.BankTransfer;
import com.vinhnq.api.pro.domain.KeysetPage;
import com.vinhnq.api.pro.domain.LaunchBonus;
import com.vinhnq.api.pro.domain.EntitlementSource;
import com.vinhnq.api.pro.domain.MaxLaunch;
import com.vinhnq.api.pro.domain.MemoCode;
import com.vinhnq.api.pro.domain.Notebook;
import com.vinhnq.api.pro.domain.OrderStatus;
import com.vinhnq.api.pro.domain.PaymentOrder;
import com.vinhnq.api.pro.domain.Plan;
import com.vinhnq.api.pro.domain.Price;
import com.vinhnq.api.pro.domain.ProCombo;
import com.vinhnq.api.pro.domain.ProException;
import com.vinhnq.api.pro.domain.ProOrderClaimed;
import com.vinhnq.api.pro.domain.ProOrderCreated;
import com.vinhnq.api.pro.domain.ProOrderPaid;
import com.vinhnq.api.pro.domain.ProRules;
import com.vinhnq.api.pro.domain.Promo;
import com.vinhnq.api.pro.domain.WeekUpgrade;
import com.vinhnq.api.pro.domain.VietQrPayload;
import com.vinhnq.api.pro.domain.Voucher;
import com.vinhnq.api.pro.persistence.BankTransferRepository;
import com.vinhnq.api.pro.persistence.EntitlementRepository;
import com.vinhnq.api.pro.persistence.NotebookRepository;
import com.vinhnq.api.pro.persistence.OrderTimelineRepository;
import com.vinhnq.api.pro.persistence.PaymentRepository;
import com.vinhnq.api.pro.persistence.ViewRepository;
import com.vinhnq.api.pro.persistence.VoucherRepository;
import com.vinhnq.api.rbac.domain.Actor;
import com.vinhnq.api.rbac.domain.Permission;
import com.vinhnq.api.rbac.domain.RbacPolicy;
import com.vinhnq.api.shared.domain.ConflictException;
import com.vinhnq.api.shared.domain.InvalidInputException;
import com.vinhnq.api.shared.domain.NotFoundException;
import com.vinhnq.api.shared.domain.PageResult;
import com.vinhnq.api.user.application.UserService;
import com.vinhnq.api.user.domain.AppUser;
import io.micrometer.observation.annotation.Observed;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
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

	private final BankTransferRepository transfers;

	private final ViewRepository alerts;

	private final OrderTimelineRepository timelines;

	private final MaxLaunchService maxLaunch;

	private final NotebookRepository notebooks;

	private final NotebookAccess notebookAccess;

	private final ExpiryOfferService expiryOffers;

	private final CoursePurchases courses;

	/** The launch-week bonus ({@link LaunchBonus}) is on; off in the shared test profile so other tests never see it. */
	private final boolean launchBonus;

	private final SecureRandom random = new SecureRandom();

	private final String basePayload;

	PaymentService(PaymentRepository payments, VoucherRepository vouchers, EntitlementRepository locks,
			EntitlementService entitlements, UserService users, AuditService audit, ProProperties properties,
			ApplicationEventPublisher events, java.time.Clock clock, BankTransferRepository transfers,
			ViewRepository alerts, OrderTimelineRepository timelines, MaxLaunchService maxLaunch,
			NotebookRepository notebooks, NotebookAccess notebookAccess, ExpiryOfferService expiryOffers,
			CoursePurchases courses,
			@org.springframework.beans.factory.annotation.Value("${app.pro.launch-bonus:true}") boolean launchBonus) {
		this.clock = clock;
		this.notebooks = notebooks;
		this.notebookAccess = notebookAccess;
		this.expiryOffers = expiryOffers;
		this.courses = courses;
		this.maxLaunch = maxLaunch;
		this.transfers = transfers;
		this.alerts = alerts;
		this.timelines = timelines;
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

		/** This offer at {@code at}: {@link #publicOffers()} is cached, a scheduled price must not wait for the cache. */
		public PlanOffer asOf(Instant at) {
			return new PlanOffer(plan.asOf(at), promo, bonusMonths);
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
		return offers(maxLaunch.launched());
	}

	/** Every plan on sale, Max included (staff views and order views; never shown to members as such). */
	@Transactional(readOnly = true)
	public List<PlanOffer> offers() {
		return offers(true);
	}

	/** The plans this member may buy: Max plans only once Max is launched, or for staff (preview). */
	@Transactional(readOnly = true)
	public List<PlanOffer> offers(long userId) {
		return offers(maxLaunch.visibleTo(userId));
	}

	private List<PlanOffer> offers(boolean withMax) {
		Promo promo = payments.promo();
		Instant now = clock.instant();
		return payments.plans(now)
			.stream()
			.filter(p -> p.onSale(now) && !p.isNotebook() && !p.isCourse() && (withMax || !p.isMax()))
			.map(p -> new PlanOffer(p, promo, launchBonus ? LaunchBonus.offeredFor(p.code(), now) : 0))
			.toList();
	}

	/**
	 * The Max discount this member gets at checkout without typing a code, per Max plan: the launch offer while it
	 * runs, or the lifetime-Pro member discount, whichever is lower (they never stack). Empty when neither applies.
	 */
	@Transactional(readOnly = true)
	public Optional<MaxDiscount> maxDiscount(long userId, Plan plan) {
		if (!plan.isMax()) {
			return Optional.empty();
		}
		Instant now = clock.instant();
		Voucher launch = launchVoucher(userId, now);
		Integer launchVnd = launch == null ? null : launch.priceFor(plan.priceVnd());
		Integer lifetimeVnd = entitlements.hasLifetime(userId) ? MaxLaunch.lifetimePrice(plan.priceVnd()) : null;
		Price price = Price.of(plan.priceVnd(), null, launchVnd, lifetimeVnd);
		return switch (price.applied()) {
			case VOUCHER -> Optional.of(new MaxDiscount("launch", price.finalVnd(), launch.percentOff(), launch.endsAt()));
			case LIFETIME -> Optional.of(new MaxDiscount("lifetime", price.finalVnd(), MaxLaunch.LIFETIME_PERCENT, null));
			default -> Optional.empty();
		};
	}

	/** The launch offer as guests see it (no member, so no lifetime discount): empty when it does not run now. */
	@Transactional(readOnly = true)
	public Optional<MaxDiscount> launchDiscount(Plan plan) {
		if (!plan.isMax() || !maxLaunch.launched()) {
			return Optional.empty();
		}
		return vouchers.findByCode(MaxLaunch.VOUCHER)
			.filter(v -> v.problem(clock.instant(), 0) == null && v.coversPlan(plan))
			.map(v -> new MaxDiscount("launch", v.priceFor(plan.priceVnd()), v.percentOff(), v.endsAt()));
	}

	/**
	 * A Max discount applied without a code. {@code kind}: launch (the 7-day launch offer, until {@code endsAt}) or
	 * lifetime (lifetime-Pro members, no end).
	 */
	public record MaxDiscount(String kind, int priceVnd, Integer percentOff, Instant endsAt) {
	}

	/**
	 * What buying one Max plan now does to this member's Pro: all of it is paused while Max runs ({@code keep}, null when
	 * they have none) and none of it changes the price.
	 */
	public record MaxUpgrade(Plan plan, AccessTimeline.Keep keep) {
	}

	/** {@link MaxUpgrade} for each Max plan in {@code plans} (others are skipped), by plan code. */
	@Transactional(readOnly = true)
	public Map<String, MaxUpgrade> maxUpgrades(long userId, List<Plan> plans) {
		Map<String, MaxUpgrade> out = new HashMap<>();
		if (plans.stream().noneMatch(Plan::isMax)) {
			return out;
		}
		Instant now = clock.instant();
		List<Entitlement> live = locks.liveFor(userId, now);
		for (Plan plan : plans) {
			if (plan.isMax()) {
				out.put(plan.code(),
						new MaxUpgrade(plan, AccessTimeline.keepFor(live, now, plan.months(), plan.days())));
			}
		}
		return out;
	}

	/** The launch-offer voucher when this member can use it now (launched, in its window, not used up), else null. */
	private Voucher launchVoucher(long userId, Instant now) {
		if (!maxLaunch.launched()) {
			return null;
		}
		return vouchers.findByCode(MaxLaunch.VOUCHER)
			.filter(v -> v.problem(now, vouchers.userRedemptions(MaxLaunch.VOUCHER, userId)) == null)
			.orElse(null);
	}

	/**
	 * Mã giảm giá tự áp khi người mua không nhập mã (chủ dự án duyệt 10/12/2026: đơn 49k treo vì không biết có RAMAT).
	 * Hết hạn, hết suất hay không phủ gói thì như không có; sau ngày kết thúc của mã thì danh sách này không còn tác dụng.
	 * PRO59K: Pro 3 tháng 59.000đ tới hết 20/12 (chủ dự án duyệt 14/12/2026, V82).
	 * NOEL69K: từ 23/12/2026 còn 59.000đ (V89), giữ tên mã vì link đã gửi. MAXNOEL49: Pro Max 1 tháng 49.000đ cho mọi
	 * người (chủ dự án duyệt 23/12/2026). Cả hai tới hết 27/12.
	 * NAMMOI2027: giảm 20% Pro 3 tháng và mọi gói Max, 01/01 tới hết 10/01/2027 (chủ dự án duyệt 31/12/2026, V105).
	 */
	static final List<String> AUTO_VOUCHERS = List.of("NAMMOI2027", "NOEL69K", "MAXNOEL49", "PRO59K", "RAMAT");

	/** The first auto-applied voucher usable now by this member for {@code plan}, else null. */
	private Voucher autoVoucher(Plan plan, long userId, Instant now) {
		return autoVouchers(userId, now).stream().filter(v -> v.coversPlan(plan)).findFirst().orElse(null);
	}

	private boolean coversPlan(String code, Plan plan) {
		return vouchers.findByCode(code).map(v -> v.coversPlan(plan)).orElse(true);
	}

	/** The auto-applied vouchers this member can use now, in {@link #AUTO_VOUCHERS} order. */
	private List<Voucher> autoVouchers(long userId, Instant now) {
		return AUTO_VOUCHERS.stream()
			.flatMap(code -> vouchers.findByCode(code).stream())
			.filter(v -> v.problem(now, vouchers.userRedemptions(v.code(), userId)) == null)
			.toList();
	}

	/** A plan's price with the voucher checkout applies by itself; the code stays out. {@code endsAt} null = no end. */
	public record AutoDeal(String planCode, int priceVnd, Instant endsAt) {

		public boolean runs(Instant now) {
			return endsAt == null || now.isBefore(endsAt);
		}

	}

	/**
	 * The auto-applied deals as a guest sees them (cached with the price list, ≤ 60 s). Only {@link #AUTO_VOUCHERS}, the
	 * codes the site itself gives to every buyer: a code handed out privately never shows up here.
	 */
	@Cacheable(cacheNames = PLANS_CACHE, key = "'auto-deals'")
	@Transactional(readOnly = true)
	public List<AutoDeal> publicAutoDeals() {
		return autoDeals(0L);
	}

	/** The auto-applied deals this member would get at checkout (none for a voucher they already used up). */
	@Transactional(readOnly = true)
	public List<AutoDeal> autoDeals(long userId) {
		Instant now = clock.instant();
		LocalDate today = today();
		List<Voucher> usable = autoVouchers(userId, now);
		if (usable.isEmpty()) {
			return List.of();
		}
		List<AutoDeal> deals = new java.util.ArrayList<>();
		for (PlanOffer offer : offers(maxLaunch.launched())) {
			Plan plan = offer.plan();
			int best = offer.activePromo(today).map(p -> Math.min(p.priceVnd(), plan.priceVnd())).orElse(plan.priceVnd());
			usable.stream()
				.filter(v -> v.coversPlan(plan))
				.findFirst()
				.filter(v -> v.priceFor(plan.priceVnd()) < best)
				.ifPresent(v -> deals.add(new AutoDeal(plan.code(), v.priceFor(plan.priceVnd()), v.endsAt())));
		}
		return List.copyOf(deals);
	}

	public LocalDate today() {
		return LocalDate.ofInstant(clock.instant(), properties.dayZone());
	}

	/** The zone of local promo days (Asia/Ho_Chi_Minh). */
	public java.time.ZoneId zone() {
		return properties.dayZone();
	}

	/** The time checkout prices with (the injected clock: tests move it across a price switch). */
	public Instant now() {
		return clock.instant();
	}

	/** Any plan by code (inactive and notebook plans too): names an order's plan in order views. */
	@Transactional(readOnly = true)
	public Optional<Plan> plan(String code) {
		return payments.plan(code, clock.instant());
	}

	/**
	 * Notebook plans on sale, in catalog order (no access check: callers apply {@link NotebookAccess}). The Pro +
	 * notebooks combo is not one of them ({@link #comboOffer}).
	 */
	@Transactional(readOnly = true)
	public List<Plan> notebookPlans() {
		Instant now = clock.instant();
		return payments.plans(now).stream().filter(p -> p.isNotebook() && !p.isCombo() && p.onSale(now)).toList();
	}

	/**
	 * The combo Pro 3 months + every notebook ({@link ProCombo}) on sale now. {@code separateVnd}: what this buyer would
	 * pay today for {@link ProCombo#PRO_PLAN} ({@code separateProVnd} of it, every automatic discount included) and
	 * {@link Notebook#ALL_PLAN} (owned notebooks deducted) in two orders; both null when one of them is missing.
	 * {@code savingVnd}: the difference (0 when the combo is not cheaper, as during a Pro deal).
	 */
	public record ComboOffer(Plan plan, Integer separateProVnd, Integer separateVnd) {

		public int savingVnd() {
			return separateVnd == null ? 0 : ProCombo.saving(plan.priceVnd(), separateVnd);
		}

	}

	/** The combo as guests see it (cached with the price list): empty until notebooks are open to everyone. */
	@Cacheable(cacheNames = PLANS_CACHE, key = "'combo'")
	@Transactional(readOnly = true)
	public Optional<ComboOffer> publicCombo() {
		return notebookAccess.launched() ? comboOffer(0L, List.of()) : Optional.empty();
	}

	/**
	 * The combo this member may buy now: empty when notebooks are hidden from them, they have lifetime Pro (nothing to
	 * add) or they already own every notebook (3 months of Pro alone is cheaper).
	 */
	@Transactional(readOnly = true)
	public Optional<ComboOffer> combo(long userId) {
		List<String> owned = notebooks.owned(userId);
		if (!notebookAccess.visibleTo(userId) || entitlements.hasLifetime(userId)
				|| owned.containsAll(Notebook.ids())) {
			return Optional.empty();
		}
		return comboOffer(userId, owned);
	}

	/** {@code userId} 0: a guest. */
	private Optional<ComboOffer> comboOffer(long userId, List<String> owned) {
		Instant now = clock.instant();
		List<Plan> all = payments.plans(now);
		Optional<Integer> pro = all.stream()
			.filter(p -> ProCombo.PRO_PLAN.equals(p.code()))
			.findFirst()
			.map(p -> proPriceNow(userId, p, now));
		Optional<Integer> books = all.stream()
			.filter(p -> Notebook.ALL_PLAN.equals(p.code()))
			.findFirst()
			.map(p -> comboPrice(p, owned));
		boolean known = pro.isPresent() && books.isPresent();
		return all.stream()
			.filter(p -> p.isCombo() && p.onSale(now))
			.findFirst()
			.map(p -> new ComboOffer(p, known ? pro.get() : null, known ? pro.get() + books.get() : null));
	}

	/** What an order of this Pro plan without a typed code would cost now: the amount {@link #createOrder} charges. */
	private int proPriceNow(long userId, Plan plan, Instant now) {
		int price = price(plan, payments.promo(), autoVoucher(plan, userId, now), false,
				expiryOffers.priceFor(userId, plan, now)).finalVnd();
		return weekUpgrade(userId, plan, now).filter(w -> w.beats(plan.priceVnd(), price))
			.map(w -> w.priceFor(plan.priceVnd()))
			.orElse(price);
	}

	/** A course on sale; {@code listPriceVnd}: its regular price. */
	public record CourseOffer(Plan plan, int listPriceVnd) {
	}

	/** The courses this member may buy at checkout: none while courses are hidden from them, never one they own. */
	@Transactional(readOnly = true)
	public List<CourseOffer> courses(long userId) {
		if (!courses.visibleTo(userId)) {
			return List.of();
		}
		return coursesOnSale().stream().filter(o -> !courses.owns(userId, o.plan().course())).toList();
	}

	/** Every course on sale now, whoever asks. A course without a published chapter is not sold. */
	@Transactional(readOnly = true)
	public List<CourseOffer> coursesOnSale() {
		Instant now = clock.instant();
		return payments.plans(now)
			.stream()
			.filter(p -> p.isCourse() && p.onSale(now) && courses.published(p.course()))
			.map(p -> new CourseOffer(p, courses.listPrice(p.course())))
			.toList();
	}

	/** Cached copy of {@link #notebookPlans()} for the public catalog; evicted with the price list. */
	@Cacheable(cacheNames = PLANS_CACHE, key = "'notebooks'")
	@Transactional(readOnly = true)
	public List<Plan> publicNotebookPlans() {
		return notebookPlans();
	}

	/**
	 * What the combo ({@link Notebook#ALL_PLAN}) costs this member: its list price minus the current prices of the
	 * notebooks they own ({@link Notebook#comboPrice}); null when they own every notebook.
	 */
	private Integer comboPrice(Plan combo, List<String> owned) {
		Map<String, Integer> prices = new HashMap<>();
		notebookPlans().forEach(p -> prices.put(p.notebook(), p.priceVnd()));
		return Notebook.comboPrice(combo.priceVnd(), owned, id -> prices.getOrDefault(id, 0));
	}

	/** The combo price for this member now (see {@link #comboPrice(Plan, List)}); empty without a combo on sale. */
	@Transactional(readOnly = true)
	public Optional<Integer> comboPriceFor(long userId) {
		List<String> owned = notebooks.owned(userId);
		return notebookPlans().stream()
			.filter(p -> Notebook.ALL.equals(p.notebook()))
			.findFirst()
			.map(combo -> comboPrice(combo, owned));
	}

	@Transactional(readOnly = true)
	public Optional<PaymentOrder> current(long userId) {
		return payments.openFor(userId).filter(o -> o.status() != OrderStatus.PENDING || o.expiresAt().isAfter(clock.instant()));
	}

	/** Orders listed on the member's "Lịch sử đơn" (newest first). */
	public static final int HISTORY_LIMIT = 50;

	@Transactional(readOnly = true)
	public List<PaymentOrder> history(long userId) {
		return payments.historyFor(userId, clock.instant(), HISTORY_LIMIT);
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
			// Max chưa ra mắt: chỉ nhân sự (xem trước) mới đặt được; với người khác gói này như không tồn tại.
			.filter(p -> !p.isMax() || maxLaunch.visibleTo(user.id()))
			// Sổ tay chưa mở bán: chỉ chủ site đặt được; với người khác gói này như không tồn tại.
			.filter(p -> !p.isNotebook() || notebookAccess.visibleTo(user.id()))
			// Khoá học chưa ra mắt: chỉ nhân sự xem trước mới đặt được; với người khác gói này như không tồn tại.
			.filter(p -> !p.isCourse() || courses.visibleTo(user.id()) && courses.published(p.course()))
			.orElseThrow(() -> new InvalidInputException("Unknown plan " + planCode));
		String voucherCode = Voucher.normalize(rawVoucher);
		locks.lockUser(user.id());
		if (plan.isNotebook()) {
			plan = notebookPlan(user.id(), plan);
		}
		if (plan.isCourse() && courses.owns(user.id(), plan.course())) {
			// Mua một lần, giữ mãi: không thu tiền lần hai cho cùng một khoá.
			throw new ProException(409, "course_owned", "Bạn đã có khoá học này");
		}
		boolean lifetimeMember = entitlements.hasLifetime(user.id());
		if (lifetimeMember && (plan.isPro() || plan.isCombo())) {
			// Pro trọn đời không hết hạn: mua thêm gói Pro nào cũng không thêm được gì (Max thì vẫn mua được).
			throw new ProException(409, "already_lifetime", "Bạn đã có Pro trọn đời");
		}
		Instant now = clock.instant();
		payments.expireDue(now);
		// Mã trang thanh toán điền sẵn mà không phủ gói này: coi như không nhập mã, đừng chặn đơn (lỗi 14–23/12/2026).
		if (voucherCode != null && AUTO_VOUCHERS.contains(voucherCode) && !coversPlan(voucherCode, plan)) {
			voucherCode = null;
		}
		Optional<Voucher> voucher = voucherCode == null ? Optional.empty()
				: Optional.of(usableVoucher(voucherCode, plan, user.id(), now, true));
		// Ưu đãi ra mắt Max tự áp dụng (không cần nhập mã); vẫn là một voucher nên được đếm và khoá như mọi voucher.
		Voucher launch = plan.isMax() ? launchVoucher(user.id(), now) : null;
		// Không nhập mã mà đang có mã tự áp (RAMAT tới hết 12/12) cho gói này: áp luôn, khỏi phải đi tìm mã.
		if (launch == null && voucherCode == null) {
			launch = autoVoucher(plan, user.id(), now);
		}
		if (launch != null && !launch.code().equals(voucherCode)) {
			vouchers.lock(launch.code());
		}
		payments.lockPromo();
		Promo promo = payments.promo();
		Voucher priced = lower(plan, voucher.orElse(null), launch);
		// Ưu đãi khi Pro miễn phí hết hạn (Pro 3 tháng 79k, 48 giờ): giá do server chốt ở đây, không cộng dồn.
		Integer offerVnd = plan.isPro() ? expiryOffers.priceFor(user.id(), plan, now) : null;
		Price price = price(plan, promo, priced, lifetimeMember, offerVnd);
		// Đã mua gói 7 ngày trong 7 ngày qua (13/12/2026): số tiền gói tuần trừ vào giá thường của gói lớn hơn, một lần mỗi
		// đơn 7 ngày. Là một loại giảm giá như mọi loại khác: giá cuối thấp nhất thắng, không cộng dồn (WeekUpgrade).
		int regularVnd = plan.priceVnd();
		WeekUpgrade week = weekUpgrade(user.id(), plan, now).filter(w -> w.beats(regularVnd, price.finalVnd()))
			.orElse(null);
		Price.Applied applied = week != null ? Price.Applied.NONE : price.applied();
		boolean isPromo = applied == Price.Applied.PROMO;
		String appliedVoucher = applied == Price.Applied.VOUCHER ? priced.code() : null;
		boolean lifetimeDiscount = applied == Price.Applied.LIFETIME;
		int amount = week != null ? week.priceFor(plan.priceVnd()) : price.finalVnd();
		int creditVnd = week != null ? plan.priceVnd() - amount : 0;
		Long creditOrderId = week == null ? null : week.orderId();
		Optional<PaymentOrder> open = payments.openFor(user.id());
		if (open.isPresent()) {
			PaymentOrder existing = open.get();
			if (existing.status() == OrderStatus.PAID_CLAIMED) {
				throw new ProException(409, "order_open", "Your last order is waiting for confirmation");
			}
			boolean samePlan = existing.planCode().equals(plan.code());
			// Đơn Max tạo trước 22/12/2026 còn trừ tiền Pro (luật cũ) thì không giữ lại: thay bằng đơn đúng giá.
			boolean sameCredit = existing.creditVnd() == creditVnd
					&& java.util.Objects.equals(existing.creditOrderId(), creditOrderId);
			// Giá gốc đã tăng từ lúc tạo đơn (01/01/2027): đơn đang mở mà không đắt hơn giá bây giờ thì giữ tới khi hết hạn, kể cả
			// khi nhập thêm mã hay vừa có tiền gói 7 ngày để trừ.
			boolean beforeRise = existing.regularVnd() < plan.priceVnd() && existing.amountVnd() <= amount;
			// Không nhập mã: giữ đơn cũ, trừ khi giá bây giờ rẻ hơn (mã tự áp vừa có hiệu lực, đơn cũ còn giá thường).
			if (samePlan && (beforeRise || sameCredit && (voucherCode == null ? existing.amountVnd() <= amount
					: java.util.Objects.equals(existing.voucherCode(), appliedVoucher)
						&& existing.amountVnd() == amount))) {
				return new Created(existing, false);
			}
			payments.cancel(existing.id(), user.id(), "replaced", now);
		}
		// Checkout creates the order as soon as a plan is picked: switching back reuses that plan's code (one memo
		// per member, plan and price for the order's validity) instead of minting a new one each click.
		Optional<String> reopened = creditOrderId != null ? Optional.empty()
				: payments.reopenReplaced(user.id(), plan.code(), amount, appliedVoucher, creditVnd, now);
		if (reopened.isPresent()) {
			return new Created(payments.findByCode(reopened.get()).orElseThrow(), false);
		}
		Instant expiresAt = now.plus(properties.orderTtl());
		for (int attempt = 0; attempt < 10; attempt++) {
			String code = MemoCode.generate(random);
			// A notebook order lasts nothing (months = days = 0, see V52): it grants notebooks, never Pro time. The
			// combo keeps its 3 months: it grants both. A course order lasts nothing either (V90).
			boolean timeless = plan.isCourse() || (plan.isNotebook() && !plan.isCombo());
			Optional<Long> id = payments.insertOrder(code, user.id(), plan.code(), amount, plan.priceVnd(),
					timeless ? 0 : plan.months(), timeless ? 0 : plan.days(), isPromo, expiresAt,
					appliedVoucher, plan.tier(), lifetimeDiscount, plan.notebook(), creditVnd, creditOrderId,
					plan.course());
			if (id.isPresent()) {
				if (applied == Price.Applied.OFFER) {
					expiryOffers.used(user.id(), id.get(), now);
				}
				events.publishEvent(new ProOrderCreated(user.id(), code, plan.code(), isPromo));
				return new Created(payments.findByCode(code).orElseThrow(), true);
			}
		}
		throw new IllegalStateException("Could not allocate an order code");
	}

	/**
	 * The 7-day upgrade credit this member would get on {@code plan} now ({@link WeekUpgrade}): a PRO_7D order paid in
	 * the last {@link WeekUpgrade#WINDOW} and not used yet. Whether it beats the other discounts is up to the caller.
	 */
	@Transactional(readOnly = true)
	public Optional<WeekUpgrade> weekUpgrade(long userId, Plan plan, Instant now) {
		if (!WeekUpgrade.covers(plan)) {
			return Optional.empty();
		}
		return payments.weekUpgrade(userId, now.minus(WeekUpgrade.WINDOW));
	}

	/** Whether the member ever paid for an order (checkout highlights the 7-day plan for those who never did). */
	@Transactional(readOnly = true)
	public boolean hasPaid(long userId) {
		return payments.hasPaid(userId);
	}

	/**
	 * Replaces the member's open Max order when it still carries the Pro credit of the old rule (orders created before
	 * 22/12/2026): Max now pauses Pro instead of using it up, so the order is priced again without the credit, through
	 * {@link #createOrder} (same plan, same voucher when it still applies). Only a PENDING order is touched (a claimed
	 * one waits for the money; whatever arrives is honoured). Checkout reads the status after this, so it shows the new
	 * amount and QR.
	 * @return whether the order was replaced
	 */
	@Transactional
	public boolean repriceMaxOrder(AppUser user) {
		Optional<PaymentOrder> open = current(user.id())
			.filter(o -> o.isMax() && o.status() == OrderStatus.PENDING && o.creditVnd() > 0);
		if (open.isEmpty() || !paymentsEnabled()) {
			return false;
		}
		PaymentOrder order = open.get();
		String voucher = MaxLaunch.VOUCHER.equals(order.voucherCode()) ? null : order.voucherCode();
		try {
			createOrder(user, order.planCode(), voucher);
		}
		catch (ProException ex) {
			if (voucher == null) {
				throw ex;
			}
			createOrder(user, order.planCode(), null);
		}
		return true;
	}

	/**
	 * A notebook plan as this member may buy it (caller holds the member's lock): 409 notebook_owned when they already
	 * own what it sells (every notebook, for the combo). The combo is priced with {@link #comboPrice} (owned notebooks
	 * deducted), as its regular price for this member. The Pro + notebooks combo ({@link ProCombo}) keeps one price
	 * for everyone (nothing deducted); a member owning every notebook gets 409 notebook_owned for it too.
	 */
	private Plan notebookPlan(long userId, Plan plan) {
		List<String> owned = notebooks.owned(userId);
		// The owner reads every notebook anyway (NotebookService) but may still order one to test checkout.
		if (owned.containsAll(Notebook.granted(plan.notebook()))) {
			throw new ProException(409, "notebook_owned", "Bạn đã có sổ tay này");
		}
		if (plan.isCombo() || !Notebook.ALL.equals(plan.notebook()) || owned.isEmpty()) {
			return plan;
		}
		Integer price = comboPrice(plan, owned);
		return new Plan(plan.code(), plan.nameVi(), plan.nameEn(), price, plan.months(), plan.days(), plan.active(),
				plan.lifetime(), plan.availableFrom(), null, null, plan.tier(), plan.notebook());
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
		boolean withMax = maxLaunch.visibleTo(user.id());
		boolean lifetimeMember = withMax && entitlements.hasLifetime(user.id());
		List<Quote> quotes = payments.plans(at)
			.stream()
			.filter(p -> p.onSale(at) && !p.isNotebook() && !p.isCourse() && (withMax || !p.isMax()))
			.map(plan -> {
				Integer offerVnd = plan.isPro() ? expiryOffers.priceFor(user.id(), plan, at) : null;
				return voucher.coversPlan(plan)
						? new Quote(plan, price(plan, promo, voucher, lifetimeMember, offerVnd), null)
						: new Quote(plan, price(plan, promo, autoVoucher(plan, user.id(), at), lifetimeMember, offerVnd),
								Voucher.WRONG_PLAN);
			})
			.toList();
		if (quotes.stream().allMatch(q -> q.error() != null)) {
			throw Voucher.exception(Voucher.WRONG_PLAN);
		}
		return quotes;
	}

	private Price price(Plan plan, Promo promo, Voucher voucher) {
		return price(plan, promo, voucher, false);
	}

	/** {@code lifetimeMember}: the buyer has lifetime Pro, so a Max plan may get the member discount. */
	private Price price(Plan plan, Promo promo, Voucher voucher, boolean lifetimeMember) {
		return price(plan, promo, voucher, lifetimeMember, null);
	}

	/** {@code offerVnd}: the trial-expiry offer price of this plan for the buyer ({@link ExpiryOfferService}), or null. */
	private Price price(Plan plan, Promo promo, Voucher voucher, boolean lifetimeMember, Integer offerVnd) {
		// The combo is never discounted (ProCombo): no promo either, even one an admin pointed at it.
		// A course neither: its early price is the plan's own price.
		Integer promoPrice = !plan.isCombo() && !plan.isCourse() && promo.appliesTo(plan.code(), today()) ? promo.priceVnd() : null;
		Integer lifetimePrice = lifetimeMember && plan.isMax() ? MaxLaunch.lifetimePrice(plan.priceVnd()) : null;
		return Price.of(plan.priceVnd(), promoPrice, voucher == null ? null : voucher.priceFor(plan.priceVnd()),
				lifetimePrice, plan.isCombo() ? null : offerVnd);
	}

	/** The voucher that makes {@code plan} cheaper (either may be null; on a tie the first). */
	private static Voucher lower(Plan plan, Voucher a, Voucher b) {
		if (a == null || b == null) {
			return a == null ? b : a;
		}
		return b.priceFor(plan.priceVnd()) < a.priceFor(plan.priceVnd()) ? b : a;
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
		RbacPolicy.require(actor, Permission.ORDERS_VIEW);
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
		return confirm(code, actor.userId(), providerRef, false).order();
	}

	private record Confirmed(PaymentOrder order, boolean changed) {
	}

	/** Two paid orders of one member created this close together: the second is most likely a double payment. */
	static final Duration DUPLICATE_WINDOW = Duration.ofDays(1);

	/**
	 * @param paidLate the money is already in the account (bank feed, or an admin matching a received transfer): a
	 * CANCELLED order (replaced at checkout, cancelled by its member or an admin) is confirmed too, so money received
	 * always delivers what was paid for. The admin's plain Confirm button keeps refusing cancelled orders (409).
	 */
	private Confirmed confirm(String code, Long by, String providerRef, boolean paidLate) {
		PaymentOrder order = lockForConfirm(code);
		if (order.status() == OrderStatus.CONFIRMED) {
			return new Confirmed(order, false);
		}
		if (order.status() == OrderStatus.CANCELLED && !paidLate) {
			throw new ConflictException("A cancelled order cannot be confirmed");
		}
		if (order.isCourse() && courses.owns(order.userId(), order.course())) {
			// The bank feed parks this money (holdNote); by hand it is refused too, so nobody pays twice for one course.
			throw new ConflictException("The member already owns this course: refund this transfer instead");
		}
		Instant now = clock.instant();
		boolean voucherOverCap = voucherOverCap(order);
		payments.confirm(order.id(), by, providerRef, now, paidLate);
		boolean lifetime = payments.plan(order.planCode(), now).map(Plan::lifetime).orElse(false);
		Instant end;
		int bonus = 0;
		List<String> notebooksGranted = List.of();
		if (order.isCombo()) {
			// Combo: every notebook for good (as NB_ALL) and the order's months of Pro, granted like PRO_3M (extends the
			// current Pro; under Max it waits its turn). No launch bonus: it only ever applies to PRO_3M.
			notebooksGranted = notebooks.grant(order.userId(), Notebook.granted(order.notebook()), "PAYMENT", order.id(),
					by, "order " + order.code());
			end = entitlements.grantPayment(order.userId(), order.months(), order.days(), order.id(), by,
					"order " + order.code());
		}
		else if (order.isCourse()) {
			// Khoá học: quyền vĩnh viễn, không đụng tới thời hạn Pro / Max.
			courses.grant(order.userId(), order.course(), order.id(), by);
			end = null;
		}
		else if (order.isNotebook()) {
			// Sổ tay: quyền vĩnh viễn, không đụng tới thời hạn Pro / Max. Sổ đã có thì giữ nguyên (không cấp lại).
			notebooksGranted = notebooks.grant(order.userId(), Notebook.granted(order.notebook()), "PAYMENT", order.id(),
					by, "order " + order.code());
			end = null;
		}
		else if (order.isMax()) {
			// Max chạy trên Pro: mọi Pro còn lại (trả phí, combo, tặng, quản trị cấp) tạm dừng, chạy tiếp khi Max hết. Kể cả
			// đơn cũ từng trừ tiền Pro vào giá: tiền đã về thì vẫn mở Max, không cắt Pro.
			end = entitlements.grantMax(order.userId(), EntitlementSource.PAYMENT, order.months(), order.days(),
					order.id(), by, "order " + order.code());
		}
		else if (lifetime) {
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
		if (order.isNotebook()) {
			detail.put("notebook", order.notebook());
			detail.put("notebooksGranted", notebooksGranted);
		}
		if (order.isCourse()) {
			detail.put("course", order.course());
		}
		if (order.isCombo()) {
			detail.put("combo", true);
			detail.put("proUntil", String.valueOf(end));
		}
		if (order.isMax()) {
			detail.put("tier", "MAX");
			detail.put("maxUntil", end.toString());
		}
		if (order.lifetimeDiscount()) {
			detail.put("lifetimeDiscount", true);
		}
		if (order.creditVnd() > 0) {
			detail.put("creditVnd", order.creditVnd());
		}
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
		if (!order.status().isOpen()) {
			// Paid after it expired, was replaced (switched plan / voucher) or was cancelled: confirmed anyway.
			detail.put("late", order.status().name());
			if (order.cancelReason() != null) {
				detail.put("cancelReason", order.cancelReason());
			}
		}
		List<String> twins = payments.otherPaidNear(order.userId(), order.id(), order.createdAt(),
				DUPLICATE_WINDOW, !order.status().isOpen());
		if (!twins.isEmpty()) {
			// Paid twice (old QR after switching plan, then the new one): both stand; the admin decides on a refund.
			detail.put("duplicateOf", twins);
			alerts.addAlert(order.userId(), AlertKind.DUPLICATE_PAY, today(),
					"orders " + order.code() + ", " + String.join(", ", twins));
		}
		audit.record(by, "pro.order.confirm", "payment_order:" + order.code(), detail);
		PaymentOrder confirmed = payments.findByCode(code).orElseThrow();
		// The "payment received" mail goes out after the commit (ProEventHandlers).
		events.publishEvent(new ProOrderPaid(order.userId(), order.code(), end));
		return new Confirmed(confirmed, true);
	}

	/** Member, then voucher row, then order row: the same order as createOrder (no lock cycle between the two). */
	private PaymentOrder lockForConfirm(String code) {
		payments.findByCode(code).ifPresent(o -> {
			locks.lockUser(o.userId());
			if (o.voucherCode() != null) {
				vouchers.lock(o.voucherCode());
			}
		});
		return payments.lockByCode(code).orElseThrow(() -> new NotFoundException("No order " + code));
	}

	/** An order paid later than this after it expired waits for the admin; earlier it activates by itself. */
	static final Duration LATE_WINDOW = Duration.ofDays(14);

	/**
	 * Why a transfer with the right code and amount still waits for the admin instead of confirming its order: the
	 * order's price rests on a once-only discount another paid order already used, it buys a course the member already
	 * owns, or it expired too long ago. Empty =
	 * confirm now. The caller holds the locks of {@link #lockForConfirm}.
	 */
	private Optional<String> holdNote(PaymentOrder order, Instant now) {
		if (order.isCourse() && courses.owns(order.userId(), order.course())) {
			return Optional.of(BankTransfer.COURSE_OWNED);
		}
		if (order.voucherCode() != null) {
			int used = vouchers.userRedemptions(order.voucherCode(), order.userId());
			Optional<Voucher> voucher = vouchers.findByCode(order.voucherCode());
			if (voucher.isPresent() && used >= voucher.get().perUserLimit()) {
				return Optional.of(BankTransfer.voucherUsed(order.voucherCode()));
			}
		}
		if (order.creditOrderId() != null) {
			Optional<String> other = payments.paidWithCredit(order.creditOrderId());
			if (other.isPresent()) {
				return other.map(BankTransfer::creditUsed);
			}
		}
		if (now.isAfter(order.expiresAt().plus(LATE_WINDOW))) {
			return Optional.of(BankTransfer.late(Duration.between(order.expiresAt(), now).toDays()));
		}
		return Optional.empty();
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
		RbacPolicy.require(actor, Permission.PLANS_MANAGE);
		return payments.plans(clock.instant());
	}

	@Transactional
	@CacheEvict(cacheNames = PLANS_CACHE, allEntries = true)
	public Plan updatePlan(Actor actor, String code, String nameVi, String nameEn, int priceVnd, int months,
			boolean active) {
		RbacPolicy.require(actor, Permission.PLANS_MANAGE);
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
		RbacPolicy.require(actor, Permission.PLANS_MANAGE);
		return payments.promo();
	}

	/**
	 * Sets the promo. {@code startsOn} / {@code endsOn}: first and last local day it applies (null = no start / no
	 * end); {@code cap} {@link Promo#UNLIMITED} = no slot limit.
	 */
	@Transactional
	@CacheEvict(cacheNames = PLANS_CACHE, allEntries = true)
	public Promo updatePromo(Actor actor, String planCode, int priceVnd, int cap, LocalDate startsOn,
			LocalDate endsOn, boolean active) {
		RbacPolicy.require(actor, Permission.PLANS_MANAGE);
		if (planCode == null || payments.plan(planCode, clock.instant()).isEmpty()) {
			throw new InvalidInputException("Unknown plan " + planCode);
		}
		if (priceVnd < Plan.MIN_PRICE || priceVnd > Plan.MAX_PRICE) {
			throw new InvalidInputException("priceVnd must be between " + Plan.MIN_PRICE + " and " + Plan.MAX_PRICE);
		}
		if (cap < 0 || cap > Promo.UNLIMITED) {
			throw new InvalidInputException("cap must be between 0 and " + Promo.UNLIMITED);
		}
		if (startsOn != null && endsOn != null && startsOn.isAfter(endsOn)) {
			throw new InvalidInputException("startsOn must not be after endsOn");
		}
		payments.updatePromo(planCode, priceVnd, cap, startsOn, endsOn, active, actor.userId());
		Map<String, Object> detail = new HashMap<>();
		detail.put("plan", planCode);
		detail.put("priceVnd", priceVnd);
		detail.put("cap", cap);
		detail.put("active", active);
		if (startsOn != null) {
			detail.put("startsOn", startsOn.toString());
		}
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
		if (providerRef != null
				&& (payments.findByProviderRef(providerRef).isPresent() || transfers.exists(providerRef))) {
			return Result.DUPLICATE;
		}
		List<String> codes = memo == null ? List.of() : codesIn(memo);
		Optional<PaymentOrder> order = codes.stream().map(payments::findByCode).flatMap(Optional::stream).findFirst();
		String code = order.map(PaymentOrder::code).orElse(codes.isEmpty() ? "" : codes.getFirst());
		if (order.isEmpty()) {
			park(providerRef, amountVnd, memo, code,
					code.isEmpty() ? BankTransfer.Reason.NO_CODE : BankTransfer.Reason.UNKNOWN_CODE, null);
			return Result.UNMATCHED;
		}
		if (order.get().amountVnd() != amountVnd) {
			// Under- or over-payment: never granted automatically; the admin matches it (or refunds) from the queue.
			park(providerRef, amountVnd, memo, code, BankTransfer.Reason.AMOUNT, null);
			return Result.UNMATCHED;
		}
		// Any status but CONFIRMED: PENDING / PAID_CLAIMED as usual, EXPIRED / CANCELLED (replaced) paid late, unless
		// holdNote keeps it for the admin.
		PaymentOrder paid = lockForConfirm(code);
		if (paid.status() != OrderStatus.CONFIRMED) {
			Optional<String> hold = holdNote(paid, clock.instant());
			if (hold.isPresent()) {
				// The money is kept in the queue with its reason, and the admin is alerted: match it to the order, or refund.
				park(providerRef, amountVnd, memo, code, BankTransfer.Reason.AMOUNT, hold.get());
				alerts.addAlert(paid.userId(), AlertKind.DUPLICATE_PAY, today(), "order " + code + ": " + hold.get());
				return Result.UNMATCHED;
			}
			confirm(code, null, providerRef, true);
			return Result.CONFIRMED;
		}
		if (providerRef != null && providerRef.equals(paid.providerRef())) {
			// The same transfer delivered twice at once: the other delivery confirmed the order while this one ran.
			return Result.DUPLICATE;
		}
		// The order was already paid by another transfer: this money is a second payment, kept for the admin.
		park(providerRef, amountVnd, memo, code, BankTransfer.Reason.ALREADY_PAID, null);
		return Result.DUPLICATE;
	}

	private void park(String providerRef, long amountVnd, String memo, String code, BankTransfer.Reason reason,
			String note) {
		// Only the order code we found (if any): the memo is the payer's free text from their bank.
		log.warn("Unmatched transfer {} ({} VND, order code '{}', {})", providerRef, amountVnd, code,
				note == null ? reason : note);
		if (providerRef != null) {
			transfers.record(providerRef, amountVnd, memo, code, reason, note, clock.instant());
		}
	}

	/**
	 * Order codes in a memo, most likely first: the code as typed (any case), then the code with spaces / dashes /
	 * dots inside it removed ("sr ab-cde" → SRABCDE). The caller takes the first that is a real order.
	 */
	static List<String> codesIn(String memo) {
		String upper = memo.toUpperCase(java.util.Locale.ROOT);
		java.util.regex.Pattern pattern = java.util.regex.Pattern.compile("SR[" + MemoCode.ALPHABET + "]{5}");
		List<String> found = new ArrayList<>();
		for (String text : List.of(upper, upper.replaceAll("[^A-Z0-9]", ""))) {
			java.util.regex.Matcher m = pattern.matcher(text);
			while (m.find()) {
				if (!found.contains(m.group())) {
					found.add(m.group());
				}
			}
		}
		return found;
	}

	/**
	 * Admin order detail: what happened around this order (audit rows, the buyer's checkout funnel events while it was
	 * open, the mails sent to the buyer about it), oldest first. The order's own moments come from its row.
	 */
	@Transactional(readOnly = true)
	public List<com.vinhnq.api.pro.domain.OrderTimelineEntry> timeline(Actor actor, String code) {
		RbacPolicy.require(actor, Permission.ORDERS_VIEW);
		PaymentOrder order = payments.findByCode(code).orElseThrow(() -> new NotFoundException("No order " + code));
		String email = payments.adminByIds(List.of(order.id())).stream()
			.findFirst()
			.map(row -> row.user() == null ? null : row.user().email())
			.orElse(null);
		return timelines.forOrder(order, email, List.of(com.vinhnq.api.mail.domain.MailKinds.PRO_ORDER_REMINDER,
				com.vinhnq.api.mail.domain.MailKinds.PRO_ORDER_NUDGE,
				com.vinhnq.api.mail.domain.MailKinds.PRO_PAYMENT_CONFIRMED));
	}

	// --- admin queue "Giao dịch chưa khớp" -------------------------------------------------------------------

	@Transactional(readOnly = true)
	public PageResult<BankTransfer> transfers(Actor actor, boolean openOnly, int page, int size) {
		RbacPolicy.require(actor, Permission.ORDERS_VIEW);
		return transfers.page(openOnly, page, size);
	}

	@Transactional(readOnly = true)
	public long openTransfers() {
		return transfers.countOpen();
	}

	/**
	 * The admin says this transfer pays that order (the amount may differ: the admin checked). Confirms the order with
	 * the transfer's provider id (even a cancelled / expired one: the money is there), closes the transfer, audits.
	 * @throws ConflictException the transfer is no longer open, or the order is already paid
	 */
	@Transactional
	@CacheEvict(cacheNames = PLANS_CACHE, allEntries = true)
	public BankTransfer matchTransfer(Actor actor, long id, String rawCode) {
		RbacPolicy.require(actor, Permission.MEMBERS_APPROVE);
		BankTransfer transfer = openTransfer(id);
		String code = rawCode == null ? "" : rawCode.strip().toUpperCase(java.util.Locale.ROOT);
		PaymentOrder order = payments.findByCode(code).orElseThrow(() -> new NotFoundException("No order " + code));
		if (order.status() == OrderStatus.CONFIRMED) {
			throw new ConflictException("Order " + code + " is already paid");
		}
		confirm(code, actor.userId(), transfer.providerRef(), true);
		transfers.close(id, BankTransfer.Status.MATCHED, actor.userId(), code, null, clock.instant());
		audit.record(actor.userId(), "pro.transfer.match", "bank_transfer:" + id,
				Map.of("order", code, "amountVnd", transfer.amountVnd(), "orderAmountVnd", order.amountVnd(),
						"providerRef", transfer.providerRef()));
		return transfers.lock(id).orElseThrow();
	}

	/** Handled outside the app (refunded, not ours…): closes the transfer with the admin's note, audits. */
	@Transactional
	public BankTransfer dismissTransfer(Actor actor, long id, String rawNote) {
		RbacPolicy.require(actor, Permission.MEMBERS_APPROVE);
		String note = ProRules.note(rawNote);
		if (note == null) {
			throw new InvalidInputException("note is required");
		}
		BankTransfer transfer = openTransfer(id);
		transfers.close(id, BankTransfer.Status.HANDLED, actor.userId(), null, note, clock.instant());
		audit.record(actor.userId(), "pro.transfer.handle", "bank_transfer:" + id,
				Map.of("amountVnd", transfer.amountVnd(), "note", note));
		return transfers.lock(id).orElseThrow();
	}

	private BankTransfer openTransfer(long id) {
		BankTransfer transfer = transfers.lock(id).orElseThrow(() -> new NotFoundException("No transfer " + id));
		if (transfer.status() != BankTransfer.Status.OPEN) {
			throw new ConflictException("This transfer was already handled");
		}
		return transfer;
	}

}
