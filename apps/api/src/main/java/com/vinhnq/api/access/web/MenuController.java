package com.vinhnq.api.access.web;

import com.vinhnq.api.access.application.MenuService;
import com.vinhnq.api.access.domain.Audience;
import com.vinhnq.api.access.domain.MenuBadge;
import com.vinhnq.api.access.domain.MenuItem;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.List;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Tag(name = "Menu", description = "The sidebar menu")
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class MenuController {

	private final MenuService menu;

	/**
	 * The items this visitor may see, in order (guests too). Depends on the session, so never cached by a browser or
	 * CDN; the rows themselves are cached in the API.
	 */
	@Operation(summary = "Sidebar items for this visitor")
	@GetMapping("/api/menu")
	ResponseEntity<MenuResponse> menu(Authentication authentication) {
		List<ItemResponse> items = menu.visibleTo(authentication).stream().map(ItemResponse::from).toList();
		return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(new MenuResponse(items));
	}

	record MenuResponse(List<ItemResponse> items) {
	}

	/** {@code audience} and {@code flag} let the web narrow the list further for an admin's "view as" preview. */
	record ItemResponse(String key, String group, String labelVi, String labelEn, String path, String icon,
			MenuBadge badge, Audience audience, String flag) {

		static ItemResponse from(MenuItem i) {
			return new ItemResponse(i.key(), i.group().key(), i.labelVi(), i.labelEn(), i.path(), i.icon(), i.badge(),
					i.audience(), i.requiredFlag() == null ? null : i.requiredFlag().clientKey());
		}

	}

}
