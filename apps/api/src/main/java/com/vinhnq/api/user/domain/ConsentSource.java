package com.vinhnq.api.user.domain;

import java.util.Locale;

/** Where a member gave consent to marketing email ({@link #key()} is the stored {@code marketing_consent_source}). */
public enum ConsentSource {

	/**
	 * The unticked box on the sign-up form (password or Google): "Nhắc tôi lịch ôn và gửi ưu đãi qua email". Stored as
	 * {@code signup_reminder} since 07/12/2026 (V33), so the wording agreed to is known; rows stored as {@code signup}
	 * agreed to the older "vouchers, Pro offers and new posts" wording.
	 */
	SIGNUP("signup_reminder"),

	/** The one-time card on the home page ("Bật nhắc lịch ôn qua email?"). */
	PROMPT("prompt"),

	/** The "get discount codes" line on the checkout page (/me/pro). */
	CHECKOUT("checkout"),
	/** The same line under a Pro lock (post paywall, Pro question). */
	PAYWALL("paywall"),
	/** The toggle on /me (also: switching the newsletter on, or undoing an unsubscribe). */
	SETTINGS("settings");

	private final String key;

	ConsentSource(String key) {
		this.key = key;
	}

	public String key() {
		return key;
	}

	/** Lower-case name, as the web sends it ({@code prompt}, {@code checkout}…). */
	public static ConsentSource fromName(String name) {
		return valueOf(name.toUpperCase(Locale.ROOT));
	}

}
