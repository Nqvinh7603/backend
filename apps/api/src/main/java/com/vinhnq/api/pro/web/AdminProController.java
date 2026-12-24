package com.vinhnq.api.pro.web;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.vinhnq.api.pro.application.OrderNudges;
import com.vinhnq.api.pro.application.PaymentService;
import com.vinhnq.api.pro.application.ProInboxService;
import com.vinhnq.api.pro.application.ProAdminService;
import com.vinhnq.api.pro.application.ProRequestService;
import com.vinhnq.api.pro.application.VoucherService;
import com.vinhnq.api.pro.domain.AdminMember;
import com.vinhnq.api.pro.domain.AdminOrder;
import com.vinhnq.api.pro.domain.AdminRequest;
import com.vinhnq.api.pro.domain.Entitlement;
import com.vinhnq.api.pro.domain.InboxPage;
import com.vinhnq.api.pro.domain.InboxQuery;
import com.vinhnq.api.pro.domain.KeysetPage;
import com.vinhnq.api.pro.domain.OrderStatus;
import com.vinhnq.api.pro.domain.PaymentOrder;
import com.vinhnq.api.pro.domain.Plan;
import com.vinhnq.api.pro.domain.ProAlert;
import com.vinhnq.api.pro.domain.ProRequest;
import com.vinhnq.api.pro.domain.Promo;
import com.vinhnq.api.pro.domain.QuestionView;
import com.vinhnq.api.pro.domain.RequestStatus;
import com.vinhnq.api.pro.domain.Voucher;
import com.vinhnq.api.pro.web.Views.UserBody;
import com.vinhnq.api.rbac.domain.Actor;
import com.vinhnq.api.shared.domain.InvalidInputException;
import com.vinhnq.api.shared.domain.PageResult;
import com.vinhnq.api.shared.security.SessionUser;
import com.vinhnq.api.user.application.CurrentUser;
import com.vinhnq.api.user.domain.AppUser;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Locale;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * Admin console, tab Pro: requests, members, grants, views, alerts, payment orders, plans and the promo. Acting on
 * members and payments needs members.approve (the class default); reading them orders.view; plans, the promo and
 * vouchers plans.manage.
 */
@RestController
@Tag(name = "Admin: Pro", description = "Pro approvals, grants, alerts and payments")
@RequestMapping("/api/admin/pro")
@PreAuthorize("hasAuthority('PERM_members.approve')")
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class AdminProController {

	private final CurrentUser currentUser;

	private final ProRequestService requests;

	private final ProAdminService admin;

	private final PaymentService payments;

	private final AdminProMapper mapper;

	private final VoucherService vouchers;

	private final ProInboxService inbox;

	private final com.vinhnq.api.pro.application.MaxLaunchService launches;

	private final OrderNudges nudges;

	record Page<T>(List<T> items, String nextCursor) {

		static <S, T> Page<T> of(KeysetPage<S> page, java.util.function.Function<S, T> mapper) {
			return new Page<>(page.items().stream().map(mapper).toList(), page.nextCursor());
		}

	}

	// --- requests -------------------------------------------------------------------------------------------

	record AdminRequestBody(long id, UserBody user, String status, String goal, String profileUrl, Instant createdAt,
			Instant decidedAt, String decidedByEmail, String decisionNote) {
	}

	@GetMapping("/requests")
	@PreAuthorize("hasAuthority('PERM_orders.view')")
	Page<AdminRequestBody> requests(@AuthenticationPrincipal SessionUser principal,
			@RequestParam(defaultValue = "PENDING") String status, @RequestParam(required = false) String q,
			@RequestParam(required = false) String cursor) {
		RequestStatus filter = "ALL".equalsIgnoreCase(status) ? null : parse(RequestStatus.class, status);
		return Page.of(requests.page(actor(principal), filter, q, cursor), mapper::request);
	}

	record ApproveBody(LocalDate expiresAt, @Size(max = 500) String note) {
	}

	@PostMapping("/requests/{id}/approve")
	Views.RequestBody approve(@AuthenticationPrincipal SessionUser principal, @PathVariable long id,
			@Valid @RequestBody(required = false) ApproveBody body) {
		ApproveBody b = body == null ? new ApproveBody(null, null) : body;
		return Views.RequestBody.of(requests.approve(actor(principal), id, b.expiresAt(), b.note()));
	}

	record RejectBody(@NotBlank @Size(max = 500) String reason) {
	}

	@PostMapping("/requests/{id}/reject")
	Views.RequestBody reject(@AuthenticationPrincipal SessionUser principal, @PathVariable long id,
			@Valid @RequestBody RejectBody body) {
		return Views.RequestBody.of(requests.reject(actor(principal), id, body.reason()));
	}

	// --- members, grants, views -------------------------------------------------------------------------------

	/** {@code plan}: PRO or MAX. */
	record MemberBody(long id, UserBody user, String source, Instant startsAt, Instant expiresAt, String grantedByEmail,
			String note, Instant createdAt, String plan) {
	}

	@GetMapping("/members")
	@PreAuthorize("hasAuthority('PERM_orders.view')")
	Page<MemberBody> members(@AuthenticationPrincipal SessionUser principal, @RequestParam(required = false) String q,
			@RequestParam(required = false) String cursor) {
		return Page.of(admin.members(actor(principal), q, cursor), mapper::member);
	}

	/**
	 * @param note internal, admins only; never sent to the user
	 * @param message optional plain-text line for the user's mail (gift, compensation…)
	 * @param sendMail JSON {@code notify}: false = no mail; null/absent = true ({@code notify} itself clashes with
	 * {@link Object#notify()})
	 */
	record GrantBody(@NotBlank @Size(max = 320) String email, LocalDate expiresAt, @Size(max = 500) String note,
			@Size(max = 300) String message, @JsonProperty("notify") Boolean sendMail) {
	}

	/**
	 * Gives {@code days} of Max on top of the member's Pro (their Pro is frozen meanwhile, then resumes).
	 * @param sendMail like {@link GrantBody}
	 */
	record MaxGrantBody(@NotBlank @Size(max = 320) String email, @NotNull @jakarta.validation.constraints.Min(1)
			@jakarta.validation.constraints.Max(366) Integer days, @Size(max = 500) String note,
			@Size(max = 300) String message, @JsonProperty("notify") Boolean sendMail) {
	}

	/** @param maxUntil the end of the member's Max after the grant */
	record MaxGrantedBody(long userId, String email, Instant maxUntil, boolean mailed) {
	}

	@PostMapping("/grants/max")
	@ResponseStatus(HttpStatus.CREATED)
	MaxGrantedBody grantMax(@AuthenticationPrincipal SessionUser principal, @Valid @RequestBody MaxGrantBody body) {
		ProAdminService.MaxGranted granted = admin.grantMax(actor(principal), body.email(), body.days(), body.note(),
				body.message(), !Boolean.FALSE.equals(body.sendMail()));
		return new MaxGrantedBody(granted.user().id(), granted.user().email(), granted.maxUntil(), granted.mailed());
	}

	/**
	 * One period of the member's access ledger. {@code shifted}: times this Pro period was moved by a Max grant
	 * (frozen while Max ran).
	 */
	record PeriodBody(long id, String plan, String source, Instant startsAt, Instant expiresAt, Instant revokedAt,
			Long orderId, String note, boolean active, int shifted) {
	}

	/**
	 * The member's access now and every period: "Max đến X, sau đó Pro N ngày đến Y". {@code accessUntil} null with
	 * {@code lifetime} = Pro with no end.
	 */
	record AccessBody(boolean max, Instant maxUntil, boolean proAfterMax, long proAfterMaxDays,
			Instant proAfterMaxUntil, boolean active, boolean lifetime, Instant accessUntil, List<PeriodBody> periods) {
	}

	@GetMapping("/users/{userId}/timeline")
	@PreAuthorize("hasAuthority('PERM_orders.view')")
	AccessBody accessTimeline(@AuthenticationPrincipal SessionUser principal, @PathVariable long userId) {
		ProAdminService.Timeline t = admin.timeline(actor(principal), userId);
		var now = t.now();
		List<PeriodBody> periods = t.periods().stream().map(e -> new PeriodBody(e.id(), e.plan().name(),
				e.source().name(), e.startsAt(), e.expiresAt(), e.revokedAt(), e.orderId(), e.note(), e.isActive(now.now()),
				t.shifts().getOrDefault(e.id(), 0))).toList();
		return new AccessBody(now.max(), now.maxUntil(), now.proAfterMax(), now.frozenProDays(),
				now.proAfterMaxUntil(), now.active(), now.lifetime(), now.accessUntil(), periods);
	}

	/** {@code enabled}: Max is on sale and visible to everyone; {@code launchedAt}: first switch-on (offer start). */
	record MaxLaunchBody(boolean enabled, Instant launchedAt, Instant offerEndsAt) {
	}

	record MaxLaunchInput(@NotNull Boolean enabled) {
	}

	@GetMapping("/max-launch")
	@PreAuthorize("hasAuthority('PERM_plans.manage')")
	MaxLaunchBody maxLaunch() {
		return launchBody(launches.state());
	}

	/** Owner only (403 for other admins). */
	@PutMapping("/max-launch")
	@PreAuthorize("hasAuthority('PERM_features.manage')")
	MaxLaunchBody setMaxLaunch(@AuthenticationPrincipal SessionUser principal, @Valid @RequestBody MaxLaunchInput body) {
		return launchBody(launches.set(actor(principal), body.enabled()));
	}

	private static MaxLaunchBody launchBody(com.vinhnq.api.pro.domain.MaxLaunch launch) {
		return new MaxLaunchBody(launch.enabled(), launch.launchedAt(), launch.launchedAt() == null ? null
				: launch.launchedAt().plus(com.vinhnq.api.pro.domain.MaxLaunch.PROMO_LENGTH));
	}

	/** @param mailed the user was emailed (notify on and the grant changed their Pro) */
	record GrantedBody(long userId, String email, Instant expiresAt, boolean mailed) {
	}

	@PostMapping("/grants")
	@ResponseStatus(HttpStatus.CREATED)
	GrantedBody grant(@AuthenticationPrincipal SessionUser principal, @Valid @RequestBody GrantBody body) {
		ProAdminService.Granted granted = admin.grant(actor(principal), body.email(), body.expiresAt(), body.note(),
				body.message(), !Boolean.FALSE.equals(body.sendMail()));
		AppUser user = granted.user();
		return new GrantedBody(user.id(), user.email(), body.expiresAt() == null ? null
				: requests.endOfDayPublic(body.expiresAt()), granted.mailed());
	}

	record RevokeBody(@Size(max = 500) String reason) {
	}

	record RevokedBody(int revoked) {
	}

	@PostMapping("/users/{userId}/revoke")
	RevokedBody revoke(@AuthenticationPrincipal SessionUser principal, @PathVariable long userId,
			@Valid @RequestBody(required = false) RevokeBody body) {
		return new RevokedBody(admin.revoke(actor(principal), userId, body == null ? null : body.reason()));
	}

	record ViewBody(String question, LocalDate day, Instant firstAt, Instant lastAt, int hits, String country,
			String ipHash, String sessionHash) {
	}

	record ViewsResponse(UserBody user, List<ViewBody> items, int page, int size, long total) {
	}

	/** Numbered pages, newest first: {@code page} 0-based, {@code size} 1..1000; {@code total} counts every view. */
	@GetMapping("/users/{userId}/views")
	@PreAuthorize("hasAuthority('PERM_orders.view')")
	ViewsResponse views(@AuthenticationPrincipal SessionUser principal, @PathVariable long userId,
			@RequestParam(defaultValue = "0") @Min(0) int page,
			@RequestParam(defaultValue = "" + PageResult.DEFAULT_SIZE) @Min(1) @Max(PageResult.MAX_SIZE) int size) {
		ProAdminService.ViewHistory history = admin.views(actor(principal), userId, page, size);
		PageResult<ViewBody> rows = history.page().map(mapper::view);
		return new ViewsResponse(mapper.user(history.user()), rows.items(), rows.page(), rows.size(), rows.total());
	}

	// --- inbox: orders and requests in one table -------------------------------------------------------------

	record InboxItemBody(String kind, boolean pinned, AdminOrderBody order, AdminRequestBody request) {
	}

	record InboxBody(List<InboxItemBody> items, int page, int size, long total, long pinned, InboxPage.Summary summary) {
	}

	/**
	 * Payment orders and Pro requests together (the admin "Đơn hàng" table): rows needing an admin (order
	 * PAID_CLAIMED, request PENDING) first, then newest first. {@code kind} ALL, ORDER or REQUEST; {@code status} ALL,
	 * ACTION (pinned rows only) or an order / request status; {@code q} email substring or exact order code.
	 * Numbered pages: {@code page} 0-based, {@code size} 1..1000. {@code total} and {@code pinned} count every row of
	 * the filter. Orders that need nobody (replaced at checkout, expired) are left out unless {@code noise=true} or
	 * {@code status=EXPIRED}. {@code summary} counts real orders of the search (paid, pending, claimed).
	 * {@code from} / {@code to}: Vietnam calendar days (inclusive) of the creation time; rows, counts and summary follow.
	 */
	@GetMapping("/inbox")
	@PreAuthorize("hasAuthority('PERM_orders.view')")
	InboxBody inbox(@AuthenticationPrincipal SessionUser principal, @RequestParam(defaultValue = "ALL") String kind,
			@RequestParam(defaultValue = "ALL") String status, @RequestParam(required = false) String q,
			@RequestParam(defaultValue = "false") boolean noise,
			@RequestParam(required = false) java.time.LocalDate from,
			@RequestParam(required = false) java.time.LocalDate to,
			@RequestParam(defaultValue = "0") @Min(0) int page,
			@RequestParam(defaultValue = "" + PageResult.DEFAULT_SIZE) @Min(1) @Max(PageResult.MAX_SIZE) int size) {
		InboxPage rows = inbox.page(actor(principal), new InboxQuery(InboxQuery.kind(kind), InboxQuery.status(status),
				q == null || q.isBlank() ? null : q, page, size, noise, vnStart(from), vnStart(to == null ? null : to.plusDays(1))));
		return new InboxBody(rows.items()
			.stream()
			.map(item -> new InboxItemBody(item.kind(), item.pinned(),
					item.order() == null ? null : mapper.order(item.order()),
					item.request() == null ? null : mapper.request(item.request())))
			.toList(), rows.page(), rows.size(), rows.total(), rows.pinned(), rows.summary());
	}

	private static Instant vnStart(java.time.LocalDate day) {
		return day == null ? null : day.atStartOfDay(java.time.ZoneId.of("Asia/Ho_Chi_Minh")).toInstant();
	}

	// --- alerts ---------------------------------------------------------------------------------------------

	record AlertBody(long id, UserBody user, String kind, LocalDate day, String detail, Instant createdAt,
			Instant acknowledgedAt) {
	}

	@GetMapping("/alerts")
	@PreAuthorize("hasAuthority('PERM_orders.view')")
	Page<AlertBody> alerts(@AuthenticationPrincipal SessionUser principal,
			@RequestParam(defaultValue = "OPEN") String status, @RequestParam(required = false) String cursor) {
		// ALL: open alerts pinned on top, then the rest newest first.
		if (!"OPEN".equalsIgnoreCase(status) && !"ALL".equalsIgnoreCase(status)) {
			throw new InvalidInputException("status must be OPEN or ALL");
		}
		return Page.of(admin.alerts(actor(principal), "OPEN".equalsIgnoreCase(status), cursor), mapper::alert);
	}

	@PostMapping("/alerts/{id}/ack")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void ack(@AuthenticationPrincipal SessionUser principal, @PathVariable long id) {
		admin.acknowledge(actor(principal), id);
	}

	// --- orders, plans, promo -------------------------------------------------------------------------------

	/**
	 * One order row; {@code providerRef} is the bank feed's transaction id, null until matched; {@code bonusMonths} the
	 * launch bonus granted with it; {@code intentStage} how far the buyer got at checkout: OPENED (only opened the page,
	 * which creates the order), QR (saw the VietQR), COPIED (copied memo / amount / account), CLAIMED (pressed "Tôi đã
	 * chuyển"); null on the confirm / cancel answers. {@code creditVnd}: đồng taken off the amount (the 7-day
	 * upgrade, or paid Pro on Max orders created before 22/12/2026, then with {@code creditDays}; 0 = none).
	 */
	record AdminOrderBody(long id, String code, UserBody user, String plan, int amountVnd, int regularPriceVnd,
			boolean promo, int months, int days, String status, Instant createdAt, Instant expiresAt, Instant claimedAt,
			Instant confirmedAt, Instant cancelledAt, String cancelReason, String voucherCode, String providerRef,
			int bonusMonths, String tier, boolean lifetimeDiscount, String notebook, Instant nudgedAt,
			String intentStage, int creditVnd, int creditDays) {
	}

	@GetMapping("/orders")
	@PreAuthorize("hasAuthority('PERM_orders.view')")
	Page<AdminOrderBody> orders(@AuthenticationPrincipal SessionUser principal,
			@RequestParam(defaultValue = "ALL") String status, @RequestParam(required = false) String q,
			@RequestParam(required = false) String cursor) {
		OrderStatus filter = "ALL".equalsIgnoreCase(status) ? null : parse(OrderStatus.class, status);
		return Page.of(payments.page(actor(principal), filter, q, cursor), mapper::order);
	}

	/**
	 * A manual confirm needs proof the admin looked at the bank account: the bank's transaction / reference id, stored
	 * as {@code provider_ref = manual:<ref>} and in the audit log. Missing or blank → 400.
	 */
	record ConfirmBody(@NotBlank @Size(min = 4, max = 100) String bankRef) {
	}

	@PostMapping("/orders/{code}/confirm")
	AdminOrderBody confirm(@AuthenticationPrincipal SessionUser principal, @PathVariable String code,
			@Valid @RequestBody ConfirmBody body) {
		return mapper.order(payments.confirm(actor(principal), code.toUpperCase(Locale.ROOT), body.bankRef()));
	}

	record CancelBody(@NotBlank @Size(max = 500) String reason) {
	}

	@PostMapping("/orders/{code}/cancel")
	AdminOrderBody cancelOrder(@AuthenticationPrincipal SessionUser principal, @PathVariable String code,
			@Valid @RequestBody CancelBody body) {
		return mapper.order(payments.cancel(actor(principal), code.toUpperCase(Locale.ROOT), body.reason()));
	}

	/**
	 * "Nhắc đơn": one transactional mail to the buyer of a PENDING order, at most once per order. 409 when the order
	 * is not PENDING or was already nudged; 409 {@code no_intent} when the buyer never copied the payment details
	 * (intent stage OPENED or QR: checkout creates the order on open).
	 */
	@PostMapping("/orders/{code}/nudge")
	AdminOrderBody nudge(@AuthenticationPrincipal SessionUser principal, @PathVariable String code) {
		return mapper.order(nudges.nudge(actor(principal), code.toUpperCase(Locale.ROOT)));
	}

	record TimelineBody(Instant at, String kind, String detail) {
	}

	/**
	 * What happened around an order, oldest first: {@code kind} audit.&lt;action&gt; (detail: provider ref / reason),
	 * funnel.&lt;checkout event&gt; (detail: plan / copied field / stage), mail.&lt;kind&gt; (detail: PENDING / SENT /
	 * FAILED).
	 */
	@GetMapping("/orders/{code}/timeline")
	@PreAuthorize("hasAuthority('PERM_orders.view')")
	List<TimelineBody> timeline(@AuthenticationPrincipal SessionUser principal, @PathVariable String code) {
		return payments.timeline(actor(principal), code.toUpperCase(Locale.ROOT))
			.stream()
			.map(e -> new TimelineBody(e.at(), e.kind(), e.detail()))
			.toList();
	}

	// --- bank transfers the feed could not match ("Giao dịch chưa khớp") --------------------------------------

	/**
	 * {@code reason}: NO_CODE, UNKNOWN_CODE, AMOUNT (under / over payment), ALREADY_PAID (second payment of a paid
	 * order). {@code status}: OPEN, MATCHED (to {@code matchedOrder}), HANDLED (with {@code note}).
	 */
	record TransferBody(long id, String providerRef, long amountVnd, String memo, String orderCode, String reason,
			String status, Instant receivedAt, Instant handledAt, String matchedOrder, String note) {
	}

	record TransfersBody(List<TransferBody> items, int page, int size, long total) {
	}

	private static TransferBody transfer(com.vinhnq.api.pro.domain.BankTransfer t) {
		return new TransferBody(t.id(), t.providerRef(), t.amountVnd(), t.memo(), t.orderCode(), t.reason().name(),
				t.status().name(), t.receivedAt(), t.handledAt(), t.matchedOrder(), t.note());
	}

	/** {@code status} OPEN (the queue, default) or ALL; newest first, numbered pages (0-based). */
	@GetMapping("/transfers")
	@PreAuthorize("hasAuthority('PERM_orders.view')")
	TransfersBody transfers(@AuthenticationPrincipal SessionUser principal,
			@RequestParam(defaultValue = "OPEN") String status, @RequestParam(defaultValue = "0") @Min(0) int page,
			@RequestParam(defaultValue = "" + PageResult.DEFAULT_SIZE) @Min(1) @Max(PageResult.MAX_SIZE) int size) {
		if (!"OPEN".equalsIgnoreCase(status) && !"ALL".equalsIgnoreCase(status)) {
			throw new InvalidInputException("status must be OPEN or ALL");
		}
		PageResult<TransferBody> rows = payments
			.transfers(actor(principal), "OPEN".equalsIgnoreCase(status), page, size)
			.map(AdminProController::transfer);
		return new TransfersBody(rows.items(), rows.page(), rows.size(), rows.total());
	}

	record MatchBody(@NotBlank @Size(max = 16) String orderCode) {
	}

	/** Confirms that order with this transfer (any amount: the admin checked), even if it expired or was replaced. */
	@PostMapping("/transfers/{id}/match")
	TransferBody matchTransfer(@AuthenticationPrincipal SessionUser principal, @PathVariable long id,
			@Valid @RequestBody MatchBody body) {
		return transfer(payments.matchTransfer(actor(principal), id, body.orderCode()));
	}

	record HandleBody(@NotBlank @Size(max = 500) String note) {
	}

	/** Handled outside the app (refunded, not a payment…): closed with the admin's note. */
	@PostMapping("/transfers/{id}/dismiss")
	TransferBody dismissTransfer(@AuthenticationPrincipal SessionUser principal, @PathVariable long id,
			@Valid @RequestBody HandleBody body) {
		return transfer(payments.dismissTransfer(actor(principal), id, body.note()));
	}

	/** {@code days} (read only) > 0: a day-based plan; its {@code months} stays 0 whatever a PUT sends. */
	record PlanBody(String code, @NotBlank @Size(max = 80) String nameVi, @NotBlank @Size(max = 80) String nameEn,
			@NotNull Integer priceVnd, @NotNull Integer months, Integer days, @NotNull Boolean active, Boolean lifetime,
			java.time.Instant availableFrom, Integer nextPriceVnd, java.time.Instant nextPriceFrom, String tier,
			String notebook, java.time.Instant availableUntil) {
	}

	@GetMapping("/plans")
	@PreAuthorize("hasAuthority('PERM_plans.manage')")
	List<PlanBody> plans(@AuthenticationPrincipal SessionUser principal) {
		return payments.plans(actor(principal)).stream().map(mapper::plan).toList();
	}

	@PutMapping("/plans/{code}")
	@PreAuthorize("hasAuthority('PERM_plans.manage')")
	PlanBody updatePlan(@AuthenticationPrincipal SessionUser principal, @PathVariable String code,
			@Valid @RequestBody PlanBody body) {
		return mapper.plan(payments.updatePlan(actor(principal), code, body.nameVi(), body.nameEn(), body.priceVnd(),
				body.months(), body.active()));
	}

	/**
	 * {@code startsOn} / {@code endsAt}: first and last day (Asia/Ho_Chi_Minh) the promo applies, both inclusive; null
	 * = no start (applies at once) / no end. {@code cap} {@value com.vinhnq.api.pro.domain.Promo#UNLIMITED} = no slot
	 * limit.
	 */
	record PromoBody(@NotBlank String planCode, @NotNull Integer priceVnd, @NotNull Integer cap, LocalDate startsOn,
			LocalDate endsAt, @NotNull Boolean active, Integer confirmedCount, Integer remaining) {
	}

	@GetMapping("/promo")
	@PreAuthorize("hasAuthority('PERM_plans.manage')")
	PromoBody promo(@AuthenticationPrincipal SessionUser principal) {
		return mapper.promo(payments.promo(actor(principal)));
	}

	@PutMapping("/promo")
	@PreAuthorize("hasAuthority('PERM_plans.manage')")
	PromoBody updatePromo(@AuthenticationPrincipal SessionUser principal, @Valid @RequestBody PromoBody body) {
		return mapper.promo(payments.updatePromo(actor(principal), body.planCode(), body.priceVnd(), body.cap(),
				body.startsOn(), body.endsAt(), body.active()));
	}

	// --- vouchers -------------------------------------------------------------------------------------------

	/** {@code planCodes} null = every plan; {@code redemptions} = confirmed orders priced with the code. */
	record VoucherBody(long id, String code, Integer percentOff, Integer amountOffVnd, List<String> planCodes,
			Instant startsAt, Instant endsAt, Integer maxRedemptions, int perUserLimit, boolean active,
			Instant createdAt, UserBody createdBy, int redemptions) {
	}

	record NewVoucherBody(@NotBlank @Size(max = 16) String code, Integer percentOff, Integer amountOffVnd,
			@Size(max = 10) List<@Size(max = 16) String> planCodes, Instant startsAt, Instant endsAt,
			Integer maxRedemptions, Integer perUserLimit) {
	}

	/** Newest first, numbered pages: {@code page} 0-based, {@code size} 1..1000; {@code total} counts every code. */
	@GetMapping("/vouchers")
	@PreAuthorize("hasAuthority('PERM_plans.manage')")
	PageResult<VoucherBody> vouchers(@AuthenticationPrincipal SessionUser principal,
			@RequestParam(defaultValue = "0") @Min(0) int page,
			@RequestParam(defaultValue = "" + PageResult.DEFAULT_SIZE) @Min(1) @Max(PageResult.MAX_SIZE) int size) {
		return vouchers.list(actor(principal), page, size).map(this::voucher);
	}

	@PostMapping("/vouchers")
	@PreAuthorize("hasAuthority('PERM_plans.manage')")
	@ResponseStatus(HttpStatus.CREATED)
	VoucherBody createVoucher(@AuthenticationPrincipal SessionUser principal, @Valid @RequestBody NewVoucherBody body) {
		return voucher(vouchers.create(actor(principal),
				new VoucherService.NewVoucher(body.code(), body.percentOff(), body.amountOffVnd(), body.planCodes(),
						body.startsAt(), body.endsAt(), body.maxRedemptions(), body.perUserLimit())));
	}

	@PostMapping("/vouchers/{id}/deactivate")
	@PreAuthorize("hasAuthority('PERM_plans.manage')")
	VoucherBody deactivateVoucher(@AuthenticationPrincipal SessionUser principal, @PathVariable long id) {
		return voucher(vouchers.deactivate(actor(principal), id));
	}

	private VoucherBody voucher(Voucher v) {
		return new VoucherBody(v.id(), v.code(), v.percentOff(), v.amountOffVnd(), v.planCodes(), v.startsAt(),
				v.endsAt(), v.maxRedemptions(), v.perUserLimit(), v.active(), v.createdAt(),
				v.createdBy() == null ? null : mapper.user(v.createdBy()), v.redemptions());
	}

	private Actor actor(SessionUser principal) {
		return currentUser.actor(principal);
	}

	private static <E extends Enum<E>> E parse(Class<E> type, String value) {
		try {
			return Enum.valueOf(type, value.toUpperCase(Locale.ROOT));
		}
		catch (IllegalArgumentException ex) {
			throw new InvalidInputException("Unknown status " + value);
		}
	}

}
