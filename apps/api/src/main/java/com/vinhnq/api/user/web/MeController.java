package com.vinhnq.api.user.web;

import com.vinhnq.api.shared.security.SessionUser;
import com.vinhnq.api.user.application.CurrentUser;
import com.vinhnq.api.user.domain.AppUser;
import com.vinhnq.api.user.domain.Role;
import com.vinhnq.api.user.domain.UserStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
class MeController {

	private final CurrentUser currentUser;

	MeController(CurrentUser currentUser) {
		this.currentUser = currentUser;
	}

	@GetMapping("/api/me")
	MeResponse me(@AuthenticationPrincipal SessionUser principal) {
		return MeResponse.from(currentUser.of(principal));
	}

	record MeResponse(long id, String email, String name, String avatarUrl, Role role, UserStatus status,
			boolean hasPassword, boolean hasGoogle) {

		static MeResponse from(AppUser user) {
			return new MeResponse(user.id(), user.email(), user.name(), user.avatarUrl(), user.role(), user.status(),
					user.hasPassword(), user.hasGoogle());
		}

	}

}
