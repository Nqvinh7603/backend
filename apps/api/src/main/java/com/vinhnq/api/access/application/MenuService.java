package com.vinhnq.api.access.application;

import com.vinhnq.api.access.domain.Audience;
import com.vinhnq.api.access.domain.MenuGroup;
import com.vinhnq.api.access.domain.MenuItem;
import com.vinhnq.api.access.domain.Viewer;
import com.vinhnq.api.access.persistence.MenuItemRepository;
import com.vinhnq.api.audit.application.AuditService;
import com.vinhnq.api.rbac.domain.Actor;
import com.vinhnq.api.rbac.domain.Permission;
import com.vinhnq.api.rbac.domain.RbacPolicy;
import com.vinhnq.api.shared.domain.InvalidInputException;
import com.vinhnq.api.shared.domain.NotFoundException;
import java.time.Clock;
import java.time.Instant;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.cache.Cache;
import org.springframework.cache.CacheManager;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * The sidebar menu (learning and "mine" groups). Hiding an item is cosmetic: the page behind it is still guarded by
 * its own gate. The rows are cached and filtered per request.
 */
@Service
public class MenuService {

	public static final String CACHE = "menu-items";

	private static final String ALL = "all";

	private final MenuItemRepository items;

	private final FeatureFlags flags;

	private final Viewers viewers;

	private final AuditService audit;

	private final Clock clock;

	private final Cache cache;

	MenuService(MenuItemRepository items, FeatureFlags flags, Viewers viewers, AuditService audit, Clock clock,
			CacheManager caches) {
		this.items = items;
		this.flags = flags;
		this.viewers = viewers;
		this.audit = audit;
		this.clock = clock;
		this.cache = Objects.requireNonNull(caches.getCache(CACHE), "cache " + CACHE);
	}

	/** Every item, in display order (the admin screen). */
	public List<MenuItem> all() {
		return cache.get(ALL, items::all);
	}

	/** The items this request may see: visible, in the item's audience, with its flag on and its permission held. */
	public List<MenuItem> visibleTo(Authentication authentication) {
		Viewer viewer = viewers.of(authentication);
		Set<String> authorities = authentication == null ? Set.of()
				: authentication.getAuthorities().stream().map(GrantedAuthority::getAuthority).collect(Collectors.toSet());
		return all().stream()
			.filter(MenuItem::visible)
			.filter(item -> item.audience().includes(viewer))
			.filter(item -> item.requiredFlag() == null || flags.isEnabled(item.requiredFlag(), viewer))
			.filter(item -> item.requiredPermission() == null
					|| authorities.contains(Permission.AUTHORITY_PREFIX + item.requiredPermission()))
			.toList();
	}

	@Transactional
	public MenuItem update(Actor actor, String key, MenuItem.Settings settings) {
		RbacPolicy.require(actor, Permission.MENU_MANAGE);
		if (settings.requiredPermission() != null && Permission.fromKey(settings.requiredPermission()).isEmpty()) {
			throw new InvalidInputException("Unknown permission " + settings.requiredPermission());
		}
		if (settings.audience() == null) {
			throw new InvalidInputException("audience is required");
		}
		MenuItem before = items.lock(key).orElseThrow(() -> new NotFoundException("No menu item " + key));
		if (before.settings().equals(settings)) {
			return before;
		}
		items.update(key, settings, actor.userId(), clock.instant());
		audit.record(actor.userId(), "menu.update", "menu:" + key,
				Map.of("before", snapshot(before.settings()), "after", snapshot(settings)));
		AfterCommit.clear(cache);
		return items.lock(key).orElseThrow();
	}

	/** {@code keys}: every item of the group, in the new order. */
	@Transactional
	public List<MenuItem> reorder(Actor actor, MenuGroup group, List<String> keys) {
		RbacPolicy.require(actor, Permission.MENU_MANAGE);
		List<MenuItem> current = items.lockGroup(group);
		List<String> before = current.stream().map(MenuItem::key).toList();
		if (keys.size() != before.size() || !new HashSet<>(keys).equals(new HashSet<>(before))) {
			throw new InvalidInputException("keys must list every item of the group " + group.key() + " once: " + before);
		}
		if (keys.equals(before)) {
			return current;
		}
		Instant now = clock.instant();
		for (int i = 0; i < keys.size(); i++) {
			items.setSortOrder(keys.get(i), (i + 1) * 10, actor.userId(), now);
		}
		audit.record(actor.userId(), "menu.reorder", "menu:" + group.key(), Map.of("before", before, "after", keys));
		AfterCommit.clear(cache);
		return items.lockGroup(group);
	}

	private static Map<String, Object> snapshot(MenuItem.Settings s) {
		Map<String, Object> snapshot = new LinkedHashMap<>();
		snapshot.put("visible", s.visible());
		snapshot.put("badge", s.badge() == null ? null : s.badge().name());
		snapshot.put("audience", s.audience() == null ? Audience.OFF.name() : s.audience().name());
		snapshot.put("flag", s.requiredFlag() == null ? null : s.requiredFlag().key());
		snapshot.put("permission", s.requiredPermission());
		return snapshot;
	}

}
