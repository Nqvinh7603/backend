package com.vinhnq.api.access.domain;

import java.util.Arrays;
import java.util.Locale;
import java.util.Optional;

/** Sidebar groups stored in {@code menu_item}. The admin group is not here: code derives it from permissions. */
public enum MenuGroup {

	MAIN, MINE;

	public String key() {
		return name().toLowerCase(Locale.ROOT);
	}

	public static Optional<MenuGroup> fromKey(String key) {
		return Arrays.stream(values()).filter(g -> g.key().equals(key)).findFirst();
	}

}
