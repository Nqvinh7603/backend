package com.vinhnq.api.settings.web;

import com.vinhnq.api.settings.application.BannerService;
import com.vinhnq.api.settings.domain.SiteBanner;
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
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** The site banner: a public, cacheable read for every page, and its admin editor (Hệ thống → Banner). */
@RestController
@Tag(name = "Banner", description = "Site-wide top banner")
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class BannerController {

	private final BannerService banners;

	private final CurrentUser currentUser;

	record PublicBanner(long id, String textVi, String textEn, String link, Instant startsAt, Instant endsAt) {
	}

	/** 204 when nothing shows now. Public and shared-cacheable for a minute; the web caches it again by tag. */
	@GetMapping("/api/banner")
	ResponseEntity<PublicBanner> current() {
		Instant now = Instant.now();
		CacheControl cache = CacheControl.maxAge(Duration.ofSeconds(60)).cachePublic();
		return banners.activeBanner()
			.stream()
			.filter(b -> b.showsAt(now))
			.findFirst()
			.map(b -> ResponseEntity.ok()
				.cacheControl(cache)
				.body(new PublicBanner(b.id(), b.textVi(), b.textEn(), b.link(), b.startsAt(), b.endsAt())))
			.orElseGet(() -> ResponseEntity.noContent().cacheControl(cache).build());
	}

	record BannerBody(@NotBlank @Size(max = SiteBanner.MAX_TEXT) String textVi,
			@NotBlank @Size(max = SiteBanner.MAX_TEXT) String textEn, @Size(max = SiteBanner.MAX_TEXT) String link,
			Instant startsAt, Instant endsAt, @NotNull Boolean active) {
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
				body.startsAt(), body.endsAt(), body.active());
	}

	@PutMapping("/api/admin/banners/{id}")
	@PreAuthorize("hasAuthority('PERM_settings.manage')")
	SiteBanner update(@AuthenticationPrincipal SessionUser principal, @PathVariable long id,
			@Valid @RequestBody BannerBody body) {
		return banners.update(currentUser.of(principal).id(), id, body.textVi(), body.textEn(), body.link(),
				body.startsAt(), body.endsAt(), body.active());
	}

	@DeleteMapping("/api/admin/banners/{id}")
	@PreAuthorize("hasAuthority('PERM_settings.manage')")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void delete(@AuthenticationPrincipal SessionUser principal, @PathVariable long id) {
		banners.delete(currentUser.of(principal).id(), id);
	}

}
