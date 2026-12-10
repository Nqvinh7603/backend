package com.vinhnq.api.rbac.web;

import com.vinhnq.api.rbac.application.ActorProvider;
import com.vinhnq.api.rbac.application.RoleService;
import com.vinhnq.api.rbac.domain.Permission;
import com.vinhnq.api.rbac.domain.RoleDefinition;
import com.vinhnq.api.rbac.domain.RoleDraft;
import com.vinhnq.api.rbac.domain.RoleView;
import com.vinhnq.api.shared.domain.InvalidInputException;
import com.vinhnq.api.shared.security.SessionUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.ExampleObject;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.Arrays;
import java.util.EnumSet;
import java.util.List;
import java.util.Set;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Tag(name = "Admin: roles", description = "Roles and permissions (RBAC)")
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class AdminRoleController {

	private final RoleService roles;

	private final ActorProvider actors;

	/** Readable by whoever needs to pick a role: role managers, role assigners, inviters. */
	@GetMapping("/api/admin/roles")
	@PreAuthorize("hasAnyAuthority('PERM_roles.manage', 'PERM_roles.assign', 'PERM_invites.manage')")
	List<RoleResponse> list() {
		return roles.list().stream().map(RoleResponse::from).toList();
	}

	@GetMapping("/api/admin/permissions")
	@PreAuthorize("hasAnyAuthority('PERM_roles.manage', 'PERM_roles.assign', 'PERM_invites.manage')")
	List<PermissionResponse> permissions() {
		return Arrays.stream(Permission.values())
			.map(p -> new PermissionResponse(p.key(), p.description(), p.area().name(), p.ownerOnly()))
			.toList();
	}

	@Operation(summary = "Create a custom role (rank below yours, only permissions you hold)")
	@io.swagger.v3.oas.annotations.parameters.RequestBody(content = @Content(examples = @ExampleObject(
			value = """
					{"key": "REVIEWER", "name": "Reviewer", "description": "Reviews reader questions", "rank": 40, "permissions": ["contributions.review"]}""")))
	@PostMapping("/api/admin/roles")
	@ResponseStatus(HttpStatus.CREATED)
	@PreAuthorize("hasAuthority('PERM_roles.manage')")
	RoleResponse create(@AuthenticationPrincipal SessionUser principal, @Valid @RequestBody CreateRoleRequest body) {
		RoleDraft draft = new RoleDraft(body.key(), body.name(), body.description(), body.rank(),
				parse(body.permissions()));
		return RoleResponse.from(new RoleView(roles.create(actors.actorOf(principal.id()), draft), 0));
	}

	@PatchMapping("/api/admin/roles/{id}")
	@PreAuthorize("hasAuthority('PERM_roles.manage')")
	RoleResponse update(@AuthenticationPrincipal SessionUser principal, @PathVariable long id,
			@Valid @RequestBody UpdateRoleRequest body) {
		RoleDraft change = new RoleDraft(null, body.name(), body.description(), body.rank(),
				body.permissions() == null ? null : parse(body.permissions()));
		RoleDefinition updated = roles.update(actors.actorOf(principal.id()), id, change);
		return RoleResponse.from(roles.list().stream().filter(v -> v.role().id() == updated.id()).findFirst()
			.orElse(new RoleView(updated, 0)));
	}

	@DeleteMapping("/api/admin/roles/{id}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	@PreAuthorize("hasAuthority('PERM_roles.manage')")
	void delete(@AuthenticationPrincipal SessionUser principal, @PathVariable long id) {
		roles.delete(actors.actorOf(principal.id()), id);
	}

	private static Set<Permission> parse(List<String> keys) {
		Set<Permission> result = EnumSet.noneOf(Permission.class);
		for (String key : keys) {
			result.add(Permission.fromKey(key).orElseThrow(() -> new InvalidInputException("Unknown permission "
					+ key)));
		}
		return result;
	}

	record CreateRoleRequest(@NotBlank @Pattern(regexp = "[A-Za-z][A-Za-z0-9_]{1,31}") String key,
			@NotBlank @Size(max = 64) String name, @Size(max = 500) String description,
			@NotNull @Min(0) @Max(99) Integer rank, @NotNull List<String> permissions) {
	}

	record UpdateRoleRequest(@Size(min = 1, max = 64) String name, @Size(max = 500) String description,
			@Min(0) @Max(99) Integer rank, List<String> permissions) {
	}

	/** {@code area}: group in the role × permission matrix; {@code ownerOnly}: only the OWNER role ever holds it. */
	record PermissionResponse(String key, String description, String area, boolean ownerOnly) {
	}

	record RoleResponse(long id, String key, String name, String description, int rank, boolean system,
			List<String> permissions, long members) {

		static RoleResponse from(RoleView view) {
			RoleDefinition r = view.role();
			return new RoleResponse(r.id(), r.key(), r.name(), r.description(), r.rank(), r.system(),
					r.permissions().stream().map(Permission::key).sorted().toList(), view.members());
		}

	}

}
