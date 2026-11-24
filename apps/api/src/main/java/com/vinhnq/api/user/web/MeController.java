package com.vinhnq.api.user.web;

import com.vinhnq.api.rbac.domain.Permission;
import com.vinhnq.api.rbac.domain.RoleSummary;
import com.vinhnq.api.shared.security.SessionUser;
import com.vinhnq.api.user.application.CurrentUser;
import com.vinhnq.api.user.application.UserService;
import com.vinhnq.api.user.domain.AppUser;
import com.vinhnq.api.user.domain.UserStatus;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.List;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Tag(name = "Account", description = "The signed-in user")
class MeController {

	private final CurrentUser currentUser;

	private final UserService users;

	MeController(CurrentUser currentUser, UserService users) {
		this.currentUser = currentUser;
		this.users = users;
	}

	@GetMapping("/api/me")
	MeResponse me(@AuthenticationPrincipal SessionUser principal) {
		AppUser user = currentUser.of(principal);
		List<String> permissions = users.actorOf(user).permissions().stream().map(Permission::key).sorted().toList();
		return MeResponse.from(user, permissions);
	}

	record RoleBody(String key, String name, int rank) {
	}

	record MeResponse(long id, String email, String name, String avatarUrl, RoleBody role, List<String> permissions,
			UserStatus status, boolean hasPassword, boolean hasGoogle) {

		static MeResponse from(AppUser user, List<String> permissions) {
			RoleSummary r = user.role();
			return new MeResponse(user.id(), user.email(), user.name(), user.avatarUrl(),
					new RoleBody(r.key(), r.name(), r.rank()), permissions, user.status(), user.hasPassword(),
					user.hasGoogle());
		}

	}

}
