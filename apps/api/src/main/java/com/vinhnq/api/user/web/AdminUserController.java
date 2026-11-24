package com.vinhnq.api.user.web;

import com.vinhnq.api.shared.domain.PageResult;
import com.vinhnq.api.user.application.CurrentUser;
import com.vinhnq.api.user.application.UserAdminService;
import com.vinhnq.api.user.domain.AppUser;
import com.vinhnq.api.user.domain.Role;
import com.vinhnq.api.user.domain.UserChange;
import com.vinhnq.api.user.domain.UserSearch;
import com.vinhnq.api.user.domain.UserStatus;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import java.time.Instant;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.core.user.OAuth2User;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

/** ADMIN/OWNER only (enforced in SecurityConfig for /api/admin/**). */
@RestController
@RequestMapping("/api/admin/users")
class AdminUserController {

	private final UserAdminService admin;

	private final CurrentUser currentUser;

	AdminUserController(UserAdminService admin, CurrentUser currentUser) {
		this.admin = admin;
		this.currentUser = currentUser;
	}

	@GetMapping
	PageResult<AdminUserResponse> list(@RequestParam(required = false) String query,
			@RequestParam(required = false) Role role, @RequestParam(required = false) UserStatus status,
			@RequestParam(defaultValue = "0") @Min(0) int page,
			@RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
		return admin.search(new UserSearch(query, role, status, page, size)).map(AdminUserResponse::from);
	}

	@PatchMapping("/{id}")
	AdminUserResponse change(@AuthenticationPrincipal OAuth2User principal, @PathVariable long id,
			@RequestBody UserChangeRequest body) {
		UserChange change = new UserChange(body.role(), body.status());
		if (change.isEmpty()) {
			throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "role or status is required");
		}
		return AdminUserResponse.from(admin.change(currentUser.of(principal), id, change));
	}

	record UserChangeRequest(Role role, UserStatus status) {
	}

	record AdminUserResponse(long id, String email, String name, String avatarUrl, Role role, UserStatus status,
			Instant createdAt, Instant lastLoginAt) {

		static AdminUserResponse from(AppUser u) {
			return new AdminUserResponse(u.id(), u.email(), u.name(), u.avatarUrl(), u.role(), u.status(),
					u.createdAt(), u.lastLoginAt());
		}

	}

}
