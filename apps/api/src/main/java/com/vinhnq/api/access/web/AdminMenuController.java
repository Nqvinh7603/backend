package com.vinhnq.api.access.web;

import com.vinhnq.api.access.application.MenuService;
import com.vinhnq.api.access.domain.Audience;
import com.vinhnq.api.access.domain.Flag;
import com.vinhnq.api.access.domain.MenuBadge;
import com.vinhnq.api.access.domain.MenuGroup;
import com.vinhnq.api.access.domain.MenuItem;
import com.vinhnq.api.rbac.application.ActorProvider;
import com.vinhnq.api.shared.domain.InvalidInputException;
import com.vinhnq.api.shared.security.SessionUser;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Tag(name = "Admin: menu", description = "Order, visibility, badge and audience of sidebar items")
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class AdminMenuController {

	private final MenuService menu;

	private final ActorProvider actors;

	@GetMapping("/api/admin/menu")
	@PreAuthorize("hasAuthority('PERM_menu.manage')")
	List<AdminItemResponse> list() {
		return menu.all().stream().map(AdminItemResponse::from).toList();
	}

	/** Replaces what an admin may change on the item (send every field). */
	@PutMapping("/api/admin/menu/{key}")
	@PreAuthorize("hasAuthority('PERM_menu.manage')")
	AdminItemResponse update(@AuthenticationPrincipal SessionUser principal, @PathVariable String key,
			@Valid @RequestBody SettingsRequest body) {
		Flag flag = body.flag() == null ? null
				: Flag.fromKey(body.flag()).orElseThrow(() -> new InvalidInputException("Unknown feature " + body.flag()));
		MenuItem.Settings settings = new MenuItem.Settings(body.visible(), body.badge(), body.audience(), flag,
				body.permission());
		return AdminItemResponse.from(menu.update(actors.actorOf(principal.id()), key, settings));
	}

	@PutMapping("/api/admin/menu/order")
	@PreAuthorize("hasAuthority('PERM_menu.manage')")
	List<AdminItemResponse> reorder(@AuthenticationPrincipal SessionUser principal,
			@Valid @RequestBody OrderRequest body) {
		MenuGroup group = MenuGroup.fromKey(body.group())
			.orElseThrow(() -> new InvalidInputException("Unknown group " + body.group()));
		return menu.reorder(actors.actorOf(principal.id()), group, body.keys())
			.stream()
			.map(AdminItemResponse::from)
			.toList();
	}

	record SettingsRequest(@NotNull Boolean visible, MenuBadge badge, @NotNull Audience audience, String flag,
			String permission) {
	}

	record OrderRequest(@NotBlank String group, @NotNull @Size(min = 1, max = 50) List<String> keys) {
	}

	record AdminItemResponse(String key, String group, String labelVi, String labelEn, String path, String icon,
			int sortOrder, boolean visible, MenuBadge badge, Audience audience, String flag, String permission,
			Instant updatedAt) {

		static AdminItemResponse from(MenuItem i) {
			return new AdminItemResponse(i.key(), i.group().key(), i.labelVi(), i.labelEn(), i.path(), i.icon(),
					i.sortOrder(), i.visible(), i.badge(), i.audience(),
					i.requiredFlag() == null ? null : i.requiredFlag().key(), i.requiredPermission(), i.updatedAt());
		}

	}

}
