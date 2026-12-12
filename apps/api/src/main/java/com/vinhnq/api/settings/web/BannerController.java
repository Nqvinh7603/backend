package com.vinhnq.api.settings.web;

import com.vinhnq.api.settings.application.BannerService;
import com.vinhnq.api.settings.domain.BannerAudience;
import com.vinhnq.api.settings.domain.BannerAudienceConflictException;
import com.vinhnq.api.settings.domain.SiteBanner;
import com.vinhnq.api.shared.error.Problems;
import com.vinhnq.api.shared.security.SessionUser;
import com.vinhnq.api.user.application.CurrentUser;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** The site banners: a public, cacheable read for every page, and their admin editor (Hệ thống → Banner). */
@RestController
@Tag(name = "Banner", description = "Site-wide top banner")
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class BannerController {

	private final BannerService banners;

	private final CurrentUser currentUser;

	record PublicBanner(long id, String textVi, String textEn, String link, Instant startsAt, Instant endsAt,
			List<BannerAudience> audiences) {

		static PublicBanner of(SiteBanner b) {
			return new PublicBanner(b.id(), b.textVi(), b.textEn(), b.link(), b.startsAt(), b.endsAt(), b.audiences());
		}

	}

	record PublicBanners(List<PublicBanner> banners) {
	}

	private static final CacheControl PUBLIC_MINUTE = CacheControl.maxAge(Duration.ofSeconds(60)).cachePublic();

	/**
	 * Every banner showing now with its audiences (at most one per audience): the same body for every viewer, so it
	 * stays public and shared-cacheable; the browser picks the viewer's own from their tier.
	 */
	@GetMapping("/api/banners")
	ResponseEntity<PublicBanners> showing() {
		Instant now = Instant.now();
		List<PublicBanner> showing = banners.activeBanners()
			.stream()
			.filter(b -> b.showsAt(now))
			.map(PublicBanner::of)
			.toList();
		return ResponseEntity.ok().cacheControl(PUBLIC_MINUTE).body(new PublicBanners(showing));
	}

	/** Before audiences (web builds that read one banner, during a deploy): the guests' banner; 204 when none. */
	@GetMapping("/api/banner")
	ResponseEntity<PublicBanner> current() {
		return BannerService.showingTo(banners.activeBanners(), BannerAudience.GUEST, Instant.now())
			.map(b -> ResponseEntity.ok().cacheControl(PUBLIC_MINUTE).body(PublicBanner.of(b)))
			.orElseGet(() -> ResponseEntity.noContent().cacheControl(PUBLIC_MINUTE).build());
	}

	/** {@code audiences} null or empty = everyone. */
	record BannerBody(@NotBlank @Size(max = SiteBanner.MAX_TEXT) String textVi,
			@NotBlank @Size(max = SiteBanner.MAX_TEXT) String textEn, @Size(max = SiteBanner.MAX_TEXT) String link,
			Instant startsAt, Instant endsAt, @NotNull Boolean active, @Size(max = 4) List<BannerAudience> audiences) {
	}

	/** 409 with a stable code and the clashing banner and audience, for the admin page. */
	@ExceptionHandler(BannerAudienceConflictException.class)
	ProblemDetail audienceConflict(BannerAudienceConflictException ex) {
		ProblemDetail problem = Problems.of(HttpStatus.CONFLICT, BannerAudienceConflictException.CODE, ex.getMessage());
		problem.setProperty("conflictId", ex.conflictId());
		problem.setProperty("audience", ex.audience().name());
		return problem;
	}

	@GetMapping("/api/admin/banners")
	@PreAuthorize("hasAuthority('PERM_settings.manage')")
	List<SiteBanner> list() {
		return banners.list();
	}

	@PostMapping("/api/admin/banners")
	@PreAuthorize("hasAuthority('PERM_settings.manage')")
	@ResponseStatus(HttpStatus.CREATED)
	SiteBanner create(@AuthenticationPrincipal SessionUser principal, @Valid @RequestBody BannerBody body) {
		return banners.create(currentUser.of(principal).id(), body.textVi(), body.textEn(), body.link(),
				body.startsAt(), body.endsAt(), body.active(), body.audiences());
	}

	@PutMapping("/api/admin/banners/{id}")
	@PreAuthorize("hasAuthority('PERM_settings.manage')")
	SiteBanner update(@AuthenticationPrincipal SessionUser principal, @PathVariable long id,
			@Valid @RequestBody BannerBody body) {
		return banners.update(currentUser.of(principal).id(), id, body.textVi(), body.textEn(), body.link(),
				body.startsAt(), body.endsAt(), body.active(), body.audiences());
	}

	@DeleteMapping("/api/admin/banners/{id}")
	@PreAuthorize("hasAuthority('PERM_settings.manage')")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void delete(@AuthenticationPrincipal SessionUser principal, @PathVariable long id) {
		banners.delete(currentUser.of(principal).id(), id);
	}

}
