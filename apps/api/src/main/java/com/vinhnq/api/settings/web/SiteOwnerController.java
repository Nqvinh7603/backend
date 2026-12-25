package com.vinhnq.api.settings.web;

import com.vinhnq.api.settings.application.SettingsService;
import com.vinhnq.api.settings.domain.SiteOwner;
import com.vinhnq.api.shared.security.SessionUser;
import com.vinhnq.api.user.application.CurrentUser;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Duration;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/** The site owner's details: a public, cacheable read for the footer, and their admin form (Cài đặt → Hệ thống). */
@RestController
@Tag(name = "Site owner", description = "Owner details in the footer")
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class SiteOwnerController {

	private static final CacheControl PUBLIC_MINUTE = CacheControl.maxAge(Duration.ofSeconds(60)).cachePublic();

	private final SettingsService settings;

	private final CurrentUser currentUser;

	/** 204 until the owner has filled the form in. */
	@GetMapping("/api/site-owner")
	ResponseEntity<SiteOwnerBody> published() {
		SiteOwner owner = settings.siteOwner();
		return owner.isComplete() ? ResponseEntity.ok().cacheControl(PUBLIC_MINUTE).body(SiteOwnerBody.of(owner))
				: ResponseEntity.noContent().cacheControl(PUBLIC_MINUTE).build();
	}

	@GetMapping("/api/admin/settings/site-owner")
	@PreAuthorize("hasAuthority('PERM_settings.manage')")
	SiteOwnerBody get() {
		return SiteOwnerBody.of(settings.siteOwner());
	}

	@PutMapping("/api/admin/settings/site-owner")
	@PreAuthorize("hasAuthority('PERM_settings.manage')")
	SiteOwnerBody put(@AuthenticationPrincipal SessionUser principal, @Valid @RequestBody SiteOwnerBody body) {
		return SiteOwnerBody.of(settings.changeSiteOwner(currentUser.of(principal).id(), body.toOwner()));
	}

	record SiteOwnerBody(@NotNull @Size(max = 120) String name, @NotNull @Size(max = 240) String address,
			@NotNull @Pattern(regexp = "\\s*([0-9][0-9-]{8,14}[0-9])?\\s*") String taxCode,
			@NotNull @Pattern(regexp = "\\s*(\\+?[0-9][0-9 .]{7,16}[0-9])?\\s*") String phone) {

		static SiteOwnerBody of(SiteOwner owner) {
			return new SiteOwnerBody(owner.name(), owner.address(), owner.taxCode(), owner.phone());
		}

		SiteOwner toOwner() {
			return new SiteOwner(name, address, taxCode, phone);
		}

		/** Everything empty takes the block down; otherwise name, address and tax code go together. */
		@AssertTrue
		boolean isCompleteOrEmpty() {
			SiteOwner owner = toOwner();
			return owner.isEmpty() || owner.isComplete();
		}

	}

}
