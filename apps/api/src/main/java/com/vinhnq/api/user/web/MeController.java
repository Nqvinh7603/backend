package com.vinhnq.api.user.web;

import com.vinhnq.api.rbac.domain.Permission;
import com.vinhnq.api.rbac.domain.RoleSummary;
import com.vinhnq.api.shared.security.SessionUser;
import com.vinhnq.api.user.application.CurrentUser;
import com.vinhnq.api.user.application.ProTierLookup;
import com.vinhnq.api.user.application.UserService;
import com.vinhnq.api.user.domain.AppUser;
import com.vinhnq.api.user.domain.UserStatus;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.time.Instant;
import java.util.List;
import java.util.Set;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Tag(name = "Account", description = "The signed-in user")
class MeController {

	private final CurrentUser currentUser;

	private final UserService users;

	private final ProTierLookup tiers;

	MeController(CurrentUser currentUser, UserService users, ProTierLookup tiers) {
		this.currentUser = currentUser;
		this.users = users;
		this.tiers = tiers;
	}

	@GetMapping("/api/me")
	MeResponse me(@AuthenticationPrincipal SessionUser principal) {
		AppUser user = currentUser.of(principal);
		Set<Permission> held = users.actorOf(user).permissions();
		List<String> permissions = held.stream().map(Permission::key).sorted().toList();
		return MeResponse.from(user, permissions, tiers.lookup(user.id(), held));
	}

	/** Account settings: the newsletter opt-in and the language of mail sent unprompted. */
	@PutMapping("/api/me/preferences")
	PreferencesBody updatePreferences(@AuthenticationPrincipal SessionUser principal,
			@Valid @RequestBody PreferencesBody body) {
		AppUser user = users.updatePreferences(currentUser.of(principal), body.notifyNewPosts(), body.locale());
		return new PreferencesBody(user.notifyNewPosts(), user.locale());
	}

	record PreferencesBody(@NotNull Boolean notifyNewPosts, @Pattern(regexp = "vi|en") String locale) {
	}

	record RoleBody(String key, String name, int rank) {
	}

	record MeResponse(long id, String email, String name, String avatarUrl, RoleBody role, List<String> permissions,
			UserStatus status, boolean hasPassword, boolean hasGoogle, boolean notifyNewPosts, String locale,
			String tier, boolean bypass, Instant proExpiresAt, String proSource) {

		static MeResponse from(AppUser user, List<String> permissions, ProTierLookup.ProTier tier) {
			RoleSummary r = user.role();
			return new MeResponse(user.id(), user.email(), user.name(), user.avatarUrl(),
					new RoleBody(r.key(), r.name(), r.rank()), permissions, user.status(), user.hasPassword(),
					user.hasGoogle(), user.notifyNewPosts(), user.locale(), tier.tier(), tier.bypass(),
					tier.expiresAt(), tier.source());
		}

	}

}
