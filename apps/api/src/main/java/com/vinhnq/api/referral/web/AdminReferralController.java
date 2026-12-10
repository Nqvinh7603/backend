package com.vinhnq.api.referral.web;

import com.vinhnq.api.referral.application.ReferralAdminService;
import com.vinhnq.api.referral.domain.AdminReferral;
import com.vinhnq.api.referral.domain.ReferralGrant;
import com.vinhnq.api.shared.domain.PageResult;
import com.vinhnq.api.shared.security.SessionUser;
import com.vinhnq.api.user.application.CurrentUser;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import java.time.Instant;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Admin review of referrals: list and read with users.read (like the overview), approve or block with members.approve
 * (the permission that grants Pro). The service checks the same permissions and the rank rule again.
 */
@RestController
@RequestMapping("/api/admin/referrals")
@Tag(name = "Referrals", description = "Personal invite link, its rewards, and the admin overview")
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class AdminReferralController {

	private final ReferralAdminService admin;

	private final CurrentUser currentUser;

	record PartyBody(long id, String email, String name, String avatarUrl, int rank) {
	}

	/** @param evidence distinct server-recorded study items and Vietnam days in the activation window */
	record EvidenceBody(int items, int days, boolean emailVerified, int minItems, int minDays) {
	}

	record ReferralBody(long id, PartyBody referrer, PartyBody friend, String status, String reason, Instant createdAt,
			Instant verifiedAt, Instant rewardedAt, int referrerDays, int referredDays, Instant approvedAt,
			String approvedBy, EvidenceBody evidence) {

		static ReferralBody of(AdminReferral r) {
			return new ReferralBody(r.id(), party(r.referrer()), party(r.friend()), r.status().name(), r.reason(),
					r.createdAt(), r.verifiedAt(), r.rewardedAt(), r.referrerDays(), r.referredDays(), r.approvedAt(),
					r.approvedByName(),
					new EvidenceBody(r.evidence().questions(), r.evidence().activeDays(), r.friendVerified(),
							com.vinhnq.api.referral.domain.ReferralRules.MIN_QUESTIONS,
							com.vinhnq.api.referral.domain.ReferralRules.MIN_ACTIVE_DAYS));
		}

		private static PartyBody party(AdminReferral.Party p) {
			return new PartyBody(p.id(), p.email(), p.name(), p.avatarUrl(), p.rank());
		}

	}

	/**
	 * @param status REVIEW (default: blocked, or pending for more than 3 days), ALL, PENDING, REWARDED, BLOCKED, EXPIRED
	 * @param q name or email of the referrer or the friend
	 * @param page 0-based page number; {@code total} counts every row of the same filter
	 */
	@GetMapping("/list")
	@PreAuthorize("hasAuthority('PERM_analytics.read')")
	ResponseEntity<PageResult<ReferralBody>> list(@AuthenticationPrincipal SessionUser principal,
			@RequestParam(required = false) String status, @RequestParam(required = false) String q,
			@RequestParam(defaultValue = "0") @Min(0) int page,
			@RequestParam(defaultValue = "" + PageResult.DEFAULT_SIZE) @Min(1) @Max(PageResult.MAX_SIZE) int size) {
		PageResult<ReferralBody> rows = admin.page(currentUser.actor(principal), status, q, page, size)
			.map(ReferralBody::of);
		return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(rows);
	}

	@GetMapping("/{id}")
	@PreAuthorize("hasAuthority('PERM_analytics.read')")
	ResponseEntity<ReferralBody> one(@AuthenticationPrincipal SessionUser principal, @PathVariable long id) {
		return ResponseEntity.ok()
			.cacheControl(CacheControl.noStore())
			.body(ReferralBody.of(admin.one(currentUser.actor(principal), id)));
	}

	/**
	 * What approving would grant now. @param approvable false when the referral is not BLOCKED or EXPIRED (the rest is
	 * then zero) @param capped a cap cuts the referrer's days: approve needs overrideCaps
	 */
	record PreviewBody(boolean approvable, int referredDays, int referrerDays, String limit, boolean capped) {
	}

	@GetMapping("/{id}/preview")
	@PreAuthorize("hasAuthority('PERM_analytics.read')")
	ResponseEntity<PreviewBody> preview(@AuthenticationPrincipal SessionUser principal, @PathVariable long id) {
		ReferralGrant grant = admin.preview(currentUser.actor(principal), id);
		PreviewBody body = grant == null ? new PreviewBody(false, 0, 0, null, false)
				: new PreviewBody(true, grant.referredDays(), grant.referrerDays(), grant.limit(), grant.capped());
		return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(body);
	}

	record ApproveBody(Boolean overrideCaps) {
	}

	@PostMapping("/{id}/approve")
	@PreAuthorize("hasAuthority('PERM_members.approve')")
	ReferralBody approve(@AuthenticationPrincipal SessionUser principal, @PathVariable long id,
			@RequestBody(required = false) ApproveBody body) {
		boolean override = body != null && Boolean.TRUE.equals(body.overrideCaps());
		return ReferralBody.of(admin.approve(currentUser.actor(principal), id, override));
	}

	@PostMapping("/{id}/block")
	@PreAuthorize("hasAuthority('PERM_members.approve')")
	ReferralBody block(@AuthenticationPrincipal SessionUser principal, @PathVariable long id) {
		return ReferralBody.of(admin.block(currentUser.actor(principal), id));
	}

}
