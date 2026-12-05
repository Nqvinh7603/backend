package com.vinhnq.api.user.domain;

import java.util.Locale;

/** Where a member gave consent to marketing email. */
public enum ConsentSource {

	/** The unticked box on the sign-up form (password or Google). */
	SIGNUP,

	/** The one-time card on the home page. */
	PROMPT,

	/** The toggle on /me (also: switching the newsletter on, or undoing an unsubscribe). */
	SETTINGS;

	public String key() {
		return name().toLowerCase(Locale.ROOT);
	}

}
