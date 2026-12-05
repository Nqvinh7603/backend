package com.vinhnq.api.admin.domain;

import java.util.Locale;

/** The tabs of the admin people table: everyone, live Pro, newsletter subscribers, staff (any role but MEMBER). */
public enum PeopleFilter {

	ALL, PRO, NEWSLETTER, ADMINS;

	/** Blank or unknown values mean {@link #ALL}. */
	public static PeopleFilter parse(String value) {
		if (value == null || value.isBlank()) {
			return ALL;
		}
		try {
			return valueOf(value.strip().toUpperCase(Locale.ROOT));
		}
		catch (IllegalArgumentException unknown) {
			return ALL;
		}
	}

}
