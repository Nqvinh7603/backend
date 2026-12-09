package com.vinhnq.api.access.domain;

import java.time.Instant;

/**
 * One sidebar item. {@code path}, labels and {@code icon} come from the seed (the web code decides how an item lights
 * up); the admin screen changes order, visibility, badge and who sees it. {@code requiredFlag} and
 * {@code requiredPermission} narrow the audience further; both are optional.
 */
public record MenuItem(String key, MenuGroup group, String labelVi, String labelEn, String path, String icon,
		int sortOrder, boolean visible, MenuBadge badge, Audience audience, Flag requiredFlag,
		String requiredPermission, Instant updatedAt) {

	/** What an admin may change on an item. */
	public record Settings(boolean visible, MenuBadge badge, Audience audience, Flag requiredFlag,
			String requiredPermission) {
	}

	public Settings settings() {
		return new Settings(visible, badge, audience, requiredFlag, requiredPermission);
	}

}
