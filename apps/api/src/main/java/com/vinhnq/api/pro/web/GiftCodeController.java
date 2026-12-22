package com.vinhnq.api.pro.web;

import com.vinhnq.api.pro.application.GiftCodeService;
import com.vinhnq.api.pro.domain.AdminGiftCode;
import com.vinhnq.api.pro.domain.GiftCode;
import com.vinhnq.api.pro.domain.PlanTier;
import com.vinhnq.api.pro.domain.GiftRedemption;
import com.vinhnq.api.pro.web.Views.UserBody;
import com.vinhnq.api.shared.domain.PageResult;
import com.vinhnq.api.shared.security.SessionUser;
import com.vinhnq.api.user.application.CurrentUser;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.Locale;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * Pro gift codes: the member's redeem box on /me/pro ({@code /api/pro/gift}) and the admin table
 * ({@code /api/admin/pro/gifts}, permission members.approve like vouchers).
 */
@RestController
@Tag(name = "Pro gift codes", description = "Redeem a Pro gift code; admin create, list and turn off")
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class GiftCodeController {

	private final CurrentUser currentUser;

	private final GiftCodeService gifts;

	private final AdminProMapper mapper;

	/**
	 * The member's newest redemption. {@code status} reserved | unlocked | expired; {@code learned} of {@code needed}
	 * distinct learning items recorded by the server since the redemption; {@code holdUntil}: a reservation expires then; {@code proUntil}: end of Pro after the unlock (null
	 * when the member already had Pro with no end); {@code closedEarly}: expired because the member got Pro another way.
	 */
	record GiftBody(String code, String campaign, int days, String status, int needed, int learned,
			Instant redeemedAt, Instant holdUntil, Instant unlockedAt, Instant proUntil, String tier,
			boolean closedEarly) {

		static GiftBody of(GiftCodeService.Progress progress) {
			GiftRedemption r = progress.redemption();
			return new GiftBody(r.code(), r.campaign(), r.days(), r.status().name().toLowerCase(Locale.ROOT),
					r.unlockAfterCards(), progress.learned(), r.redeemedAt(), r.holdUntil(), r.unlockedAt(),
					r.proUntil(), r.tier().name(), r.closedEarly());
		}

	}

	record RedeemBody(@NotBlank @Size(max = 40) String code) {
	}

	/** 204 when the member never redeemed a code. */
	@GetMapping("/api/pro/gift")
	ResponseEntity<GiftBody> current(@AuthenticationPrincipal SessionUser principal) {
		return gifts.current(currentUser.of(principal).id())
			.map(p -> ResponseEntity.ok().header(HttpHeaders.CACHE_CONTROL, "no-store").body(GiftBody.of(p)))
			.orElseGet(() -> ResponseEntity.noContent().header(HttpHeaders.CACHE_CONTROL, "no-store").build());
	}

	@PostMapping("/api/pro/gift")
	GiftBody redeem(@AuthenticationPrincipal SessionUser principal, @Valid @RequestBody RedeemBody body) {
		return GiftBody.of(gifts.redeem(currentUser.of(principal), body.code()));
	}

	// --- admin ------------------------------------------------------------------------------------------------

	/**
	 * {@code slotsTaken} = reserved + unlocked; {@code paidAfter} = unlocked members who later paid for Pro.
	 */
	record AdminGiftBody(long id, String code, int days, int maxRedemptions, Instant validFrom, Instant validUntil,
			int unlockAfterCards, boolean newMembersOnly, String campaign, String note, boolean active,
			int slotsTaken, int slotsLeft, int reserved, int unlocked, int expired, int paidAfter, Instant createdAt,
			UserBody createdBy, String tier) {
	}

	record NewGiftBody(@NotBlank @Size(max = 20) String code, Integer days, Integer maxRedemptions, Instant validFrom,
			Instant validUntil, Integer unlockAfterCards, Boolean newMembersOnly, @Size(max = 80) String campaign,
			@Size(max = 300) String note, PlanTier tier) {
	}

	/** Newest first, numbered pages: {@code page} 0-based, {@code size} 1..1000; {@code total} counts every code. */
	@GetMapping("/api/admin/pro/gifts")
	@PreAuthorize("hasAuthority('PERM_plans.manage')")
	PageResult<AdminGiftBody> list(@AuthenticationPrincipal SessionUser principal,
			@RequestParam(defaultValue = "0") @Min(0) int page,
			@RequestParam(defaultValue = "" + PageResult.DEFAULT_SIZE) @Min(1) @Max(PageResult.MAX_SIZE) int size) {
		return gifts.list(currentUser.actor(principal), page, size).map(this::admin);
	}

	@PostMapping("/api/admin/pro/gifts")
	@PreAuthorize("hasAuthority('PERM_plans.manage')")
	@ResponseStatus(HttpStatus.CREATED)
	AdminGiftBody create(@AuthenticationPrincipal SessionUser principal, @Valid @RequestBody NewGiftBody body) {
		return admin(gifts.create(currentUser.actor(principal),
				new GiftCodeService.NewGift(body.code(), body.days(), body.maxRedemptions(), body.validFrom(),
						body.validUntil(), body.unlockAfterCards(), body.newMembersOnly(), body.campaign(),
						body.note(), body.tier())));
	}

	@PostMapping("/api/admin/pro/gifts/{id}/deactivate")
	@PreAuthorize("hasAuthority('PERM_plans.manage')")
	AdminGiftBody deactivate(@AuthenticationPrincipal SessionUser principal, @PathVariable long id) {
		return admin(gifts.deactivate(currentUser.actor(principal), id));
	}

	private AdminGiftBody admin(AdminGiftCode row) {
		GiftCode g = row.code();
		return new AdminGiftBody(g.id(), g.code(), g.days(), g.maxRedemptions(), g.validFrom(), g.validUntil(),
				g.unlockAfterCards(), g.newMembersOnly(), g.campaign(), g.note(), g.active(), g.slotsTaken(),
				g.slotsLeft(), row.stats().reserved(), row.stats().unlocked(), row.stats().expired(),
				row.stats().paidAfter(), g.createdAt(), g.createdBy() == null ? null : mapper.user(g.createdBy()),
				g.tier().name());
	}

}
