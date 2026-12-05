package com.vinhnq.api.admin.domain;

import java.util.Locale;

/**
 * The tabs of the admin people table: everyone, live Pro, members who consented to marketing email ("Nhận email"),
 * staff (any role but MEMBER). {@code newsletter}, the old name of the consent tab, still parses (old links).
 */
public enum PeopleFilter {

	ALL, PRO, CONSENTED, ADMINS;

	/** Blank or unknown values mean {@link #ALL}. */
	public static PeopleFilter parse(String value) {
		if (value == null || value.isBlank()) {
			return ALL;
		}
		String key = value.strip().toUpperCase(Locale.ROOT);
		if ("NEWSLETTER".equals(key)) {
			return CONSENTED;
		}
		try {
			return valueOf(key);
		}
		catch (IllegalArgumentException unknown) {
			return ALL;
		}
	}

}
