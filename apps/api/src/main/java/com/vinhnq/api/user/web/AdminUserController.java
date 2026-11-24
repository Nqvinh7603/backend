package com.vinhnq.api.user.web;

import com.vinhnq.api.shared.domain.PageResult;
import com.vinhnq.api.shared.security.SessionUser;
import com.vinhnq.api.user.application.CurrentUser;
import com.vinhnq.api.user.application.UserAdminService;
import com.vinhnq.api.user.domain.AppUser;
import com.vinhnq.api.user.domain.UserChange;
import com.vinhnq.api.user.domain.UserSearch;
import com.vinhnq.api.user.domain.UserStatus;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.ExampleObject;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import java.time.Instant;
import java.util.Locale;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@Tag(name = "Admin: users", description = "User management")
@RequestMapping("/api/admin/users")
class AdminUserController {

	private final UserAdminService admin;

	private final CurrentUser currentUser;

	AdminUserController(UserAdminService admin, CurrentUser currentUser) {
		this.admin = admin;
		this.currentUser = currentUser;
	}

	/** {@code role} filters by role key. */
	@GetMapping
	@PreAuthorize("hasAuthority('PERM_users.read')")
	PageResult<AdminUserResponse> list(@RequestParam(required = false) String query,
			@RequestParam(required = false) String role, @RequestParam(required = false) UserStatus status,
			@RequestParam(defaultValue = "0") @Min(0) int page,
			@RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
		String roleKey = role == null || role.isBlank() ? null : role.strip().toUpperCase(Locale.ROOT);
		return admin.search(new UserSearch(query, roleKey, status, page, size)).map(AdminUserResponse::from);
	}

	/** Role changes need roles.assign, status changes users.manage (checked per field in the service). */
	@Operation(summary = "Change a user's role and/or status (ranked below yours only)")
	@io.swagger.v3.oas.annotations.parameters.RequestBody(content = @Content(examples = @ExampleObject(
			value = """
					{"role": "EDITOR", "status": "ACTIVE"}""")))
	@PatchMapping("/{id}")
	@PreAuthorize("hasAnyAuthority('PERM_roles.assign', 'PERM_users.manage')")
	AdminUserResponse change(@AuthenticationPrincipal SessionUser principal, @PathVariable long id,
			@RequestBody UserChangeRequest body) {
		UserChange change = new UserChange(body.roleId(), body.role(), body.status());
		if (change.isEmpty()) {
			throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "role, roleId or status is required");
		}
		return AdminUserResponse.from(admin.change(currentUser.actor(principal), id, change));
	}

	/** @param role a role key; {@code roleId} wins when both are given */
	record UserChangeRequest(String role, Long roleId, UserStatus status) {
	}

	/** {@code role} stays the role key (as before RBAC); name and rank are alongside. */
	record AdminUserResponse(long id, String email, String name, String avatarUrl, String role, long roleId,
			String roleName, int roleRank, UserStatus status, Instant createdAt, Instant lastLoginAt) {

		static AdminUserResponse from(AppUser u) {
			return new AdminUserResponse(u.id(), u.email(), u.name(), u.avatarUrl(), u.role().key(), u.role().id(),
					u.role().name(), u.role().rank(), u.status(), u.createdAt(), u.lastLoginAt());
		}

	}

}
