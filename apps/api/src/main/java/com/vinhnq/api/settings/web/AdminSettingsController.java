package com.vinhnq.api.settings.web;

import com.vinhnq.api.settings.application.SettingsService;
import com.vinhnq.api.settings.domain.SignupMode;
import com.vinhnq.api.shared.security.SessionUser;
import com.vinhnq.api.user.application.CurrentUser;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Tag(name = "Admin: settings", description = "Site settings")
@RequestMapping("/api/admin/settings")
@PreAuthorize("hasAuthority('PERM_settings.manage')")
class AdminSettingsController {

	private final SettingsService settings;

	private final CurrentUser currentUser;

	AdminSettingsController(SettingsService settings, CurrentUser currentUser) {
		this.settings = settings;
		this.currentUser = currentUser;
	}

	@GetMapping
	SettingsBody get() {
		return new SettingsBody(settings.signupMode());
	}

	@PutMapping
	SettingsBody put(@AuthenticationPrincipal SessionUser principal, @Valid @RequestBody SettingsBody body) {
		long actorId = currentUser.of(principal).id();
		return new SettingsBody(settings.changeSignupMode(actorId, body.signupMode()));
	}

	record SettingsBody(@NotNull SignupMode signupMode) {
	}

}
