package com.vinhnq.api.pro.web;

import com.vinhnq.api.pro.application.PaymentService;
import com.vinhnq.api.pro.application.ProAdminService;
import com.vinhnq.api.pro.application.ProRequestService;
import com.vinhnq.api.pro.domain.AdminMember;
import com.vinhnq.api.pro.domain.AdminOrder;
import com.vinhnq.api.pro.domain.AdminRequest;
import com.vinhnq.api.pro.domain.Entitlement;
import com.vinhnq.api.pro.domain.KeysetPage;
import com.vinhnq.api.pro.domain.OrderStatus;
import com.vinhnq.api.pro.domain.PaymentOrder;
import com.vinhnq.api.pro.domain.Plan;
import com.vinhnq.api.pro.domain.ProAlert;
import com.vinhnq.api.pro.domain.ProRequest;
import com.vinhnq.api.pro.domain.Promo;
import com.vinhnq.api.pro.domain.QuestionView;
import com.vinhnq.api.pro.domain.RequestStatus;
import com.vinhnq.api.pro.web.Views.UserBody;
import com.vinhnq.api.rbac.domain.Actor;
import com.vinhnq.api.shared.domain.InvalidInputException;
import com.vinhnq.api.shared.security.SessionUser;
import com.vinhnq.api.user.application.CurrentUser;
import com.vinhnq.api.user.domain.AppUser;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Locale;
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

/** Admin console, tab Pro: requests, members, grants, views, alerts, payment orders, plans and the promo. */
@RestController
@Tag(name = "Admin: Pro", description = "Pro approvals, grants, alerts and payments")
@RequestMapping("/api/admin/pro")
@PreAuthorize("hasAuthority('PERM_members.approve')")
class AdminProController {

	private final CurrentUser currentUser;

	private final ProRequestService requests;

	private final ProAdminService admin;

	private final PaymentService payments;

	AdminProController(CurrentUser currentUser, ProRequestService requests, ProAdminService admin,
			PaymentService payments) {
		this.currentUser = currentUser;
		this.requests = requests;
		this.admin = admin;
		this.payments = payments;
	}

	record Page<T>(List<T> items, String nextCursor) {

		static <S, T> Page<T> of(KeysetPage<S> page, java.util.function.Function<S, T> mapper) {
			return new Page<>(page.items().stream().map(mapper).toList(), page.nextCursor());
		}

	}

	// --- requests -------------------------------------------------------------------------------------------

	record AdminRequestBody(long id, UserBody user, String status, String goal, String profileUrl, Instant createdAt,
			Instant decidedAt, String decidedByEmail, String decisionNote) {

		static AdminRequestBody of(AdminRequest a) {
			ProRequest r = a.request();
			return new AdminRequestBody(r.id(), UserBody.of(a.user()), r.status().name(), r.goal(), r.profileUrl(),
					r.createdAt(), r.decidedAt(), a.decidedByEmail(), r.decisionNote());
		}

	}

	@GetMapping("/requests")
	Page<AdminRequestBody> requests(@AuthenticationPrincipal SessionUser principal,
			@RequestParam(defaultValue = "PENDING") String status, @RequestParam(required = false) String q,
			@RequestParam(required = false) String cursor) {
		RequestStatus filter = "ALL".equalsIgnoreCase(status) ? null : parse(RequestStatus.class, status);
		return Page.of(requests.page(actor(principal), filter, q, cursor), AdminRequestBody::of);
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

	record MemberBody(long id, UserBody user, String source, Instant startsAt, Instant expiresAt, String grantedByEmail,
			String note, Instant createdAt) {

		static MemberBody of(AdminMember m) {
			Entitlement e = m.entitlement();
			return new MemberBody(e.id(), UserBody.of(m.user()), e.source().name(), e.startsAt(), e.expiresAt(),
					m.grantedByEmail(), e.note(), e.createdAt());
		}

	}

	@GetMapping("/members")
	Page<MemberBody> members(@AuthenticationPrincipal SessionUser principal, @RequestParam(required = false) String q,
			@RequestParam(required = false) String cursor) {
		return Page.of(admin.members(actor(principal), q, cursor), MemberBody::of);
	}

	record GrantBody(@NotBlank @Size(max = 320) String email, LocalDate expiresAt, @Size(max = 500) String note) {
	}

	record GrantedBody(long userId, String email, Instant expiresAt) {
	}

	@PostMapping("/grants")
	@ResponseStatus(HttpStatus.CREATED)
	GrantedBody grant(@AuthenticationPrincipal SessionUser principal, @Valid @RequestBody GrantBody body) {
		AppUser user = admin.grant(actor(principal), body.email(), body.expiresAt(), body.note());
		return new GrantedBody(user.id(), user.email(), body.expiresAt() == null ? null
				: requests.endOfDayPublic(body.expiresAt()));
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

		static ViewBody of(QuestionView v) {
			return new ViewBody(v.question(), v.day(), v.firstAt(), v.lastAt(), v.hits(), v.country(), v.ipHash(),
					v.sessionHash());
		}

	}

	record ViewsResponse(UserBody user, List<ViewBody> items, String nextCursor) {
	}

	@GetMapping("/users/{userId}/views")
	ViewsResponse views(@AuthenticationPrincipal SessionUser principal, @PathVariable long userId,
			@RequestParam(required = false) String cursor) {
		ProAdminService.ViewHistory history = admin.views(actor(principal), userId, cursor);
		return new ViewsResponse(UserBody.of(history.user()),
				history.page().items().stream().map(ViewBody::of).toList(), history.page().nextCursor());
	}

	// --- alerts ---------------------------------------------------------------------------------------------

	record AlertBody(long id, UserBody user, String kind, LocalDate day, String detail, Instant createdAt,
			Instant acknowledgedAt) {

		static AlertBody of(ProAlert a) {
			return new AlertBody(a.id(), UserBody.of(a.user()), a.kind().name(), a.day(), a.detail(), a.createdAt(),
					a.acknowledgedAt());
		}

	}

	@GetMapping("/alerts")
	Page<AlertBody> alerts(@AuthenticationPrincipal SessionUser principal,
			@RequestParam(defaultValue = "OPEN") String status, @RequestParam(required = false) String cursor) {
		if (!"OPEN".equalsIgnoreCase(status) && !"ALL".equalsIgnoreCase(status)) {
			throw new InvalidInputException("status must be OPEN or ALL");
		}
		return Page.of(admin.alerts(actor(principal), "OPEN".equalsIgnoreCase(status), cursor), AlertBody::of);
	}

	@PostMapping("/alerts/{id}/ack")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void ack(@AuthenticationPrincipal SessionUser principal, @PathVariable long id) {
		admin.acknowledge(actor(principal), id);
	}

	// --- orders, plans, promo -------------------------------------------------------------------------------

	record AdminOrderBody(long id, String code, UserBody user, String plan, int amountVnd, int regularPriceVnd,
			boolean promo, int months, String status, Instant createdAt, Instant expiresAt, Instant claimedAt,
			Instant confirmedAt, String cancelReason) {

		static AdminOrderBody of(AdminOrder a) {
			return of(a.order(), UserBody.of(a.user()));
		}

		static AdminOrderBody of(PaymentOrder o, UserBody user) {
			return new AdminOrderBody(o.id(), o.code(), user, o.planCode(), o.amountVnd(), o.regularVnd(), o.promo(),
					o.months(), o.status().name(), o.createdAt(), o.expiresAt(), o.claimedAt(), o.confirmedAt(),
					o.cancelReason());
		}

	}

	@GetMapping("/orders")
	Page<AdminOrderBody> orders(@AuthenticationPrincipal SessionUser principal,
			@RequestParam(defaultValue = "ALL") String status, @RequestParam(required = false) String q,
			@RequestParam(required = false) String cursor) {
		OrderStatus filter = "ALL".equalsIgnoreCase(status) ? null : parse(OrderStatus.class, status);
		return Page.of(payments.page(actor(principal), filter, q, cursor), AdminOrderBody::of);
	}

	@PostMapping("/orders/{code}/confirm")
	AdminOrderBody confirm(@AuthenticationPrincipal SessionUser principal, @PathVariable String code) {
		return AdminOrderBody.of(payments.confirm(actor(principal), code.toUpperCase(Locale.ROOT)), null);
	}

	record CancelBody(@NotBlank @Size(max = 500) String reason) {
	}

	@PostMapping("/orders/{code}/cancel")
	AdminOrderBody cancelOrder(@AuthenticationPrincipal SessionUser principal, @PathVariable String code,
			@Valid @RequestBody CancelBody body) {
		return AdminOrderBody.of(payments.cancel(actor(principal), code.toUpperCase(Locale.ROOT), body.reason()), null);
	}

	record PlanBody(String code, @NotBlank @Size(max = 80) String nameVi, @NotBlank @Size(max = 80) String nameEn,
			@NotNull Integer priceVnd, @NotNull Integer months, @NotNull Boolean active) {

		static PlanBody of(Plan p) {
			return new PlanBody(p.code(), p.nameVi(), p.nameEn(), p.priceVnd(), p.months(), p.active());
		}

	}

	@GetMapping("/plans")
	List<PlanBody> plans(@AuthenticationPrincipal SessionUser principal) {
		return payments.plans(actor(principal)).stream().map(PlanBody::of).toList();
	}

	@PutMapping("/plans/{code}")
	PlanBody updatePlan(@AuthenticationPrincipal SessionUser principal, @PathVariable String code,
			@Valid @RequestBody PlanBody body) {
		return PlanBody.of(payments.updatePlan(actor(principal), code, body.nameVi(), body.nameEn(), body.priceVnd(),
				body.months(), body.active()));
	}

	record PromoBody(@NotBlank String planCode, @NotNull Integer priceVnd, @NotNull Integer cap, LocalDate endsAt,
			@NotNull Boolean active, Integer confirmedCount, Integer remaining) {

		static PromoBody of(Promo p) {
			return new PromoBody(p.planCode(), p.priceVnd(), p.cap(), p.endsOn(), p.active(), p.confirmedCount(),
					p.remaining());
		}

	}

	@GetMapping("/promo")
	PromoBody promo(@AuthenticationPrincipal SessionUser principal) {
		return PromoBody.of(payments.promo(actor(principal)));
	}

	@PutMapping("/promo")
	PromoBody updatePromo(@AuthenticationPrincipal SessionUser principal, @Valid @RequestBody PromoBody body) {
		return PromoBody.of(payments.updatePromo(actor(principal), body.planCode(), body.priceVnd(), body.cap(),
				body.endsAt(), body.active()));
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
