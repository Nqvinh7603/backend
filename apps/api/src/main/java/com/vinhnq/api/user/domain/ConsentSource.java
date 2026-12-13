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
	SETTINGS("settings"),

	/*
	 * The weekly-question opt-in line (13/12/2026), one source per placement so the admin Email screen shows which
	 * placement works: after the level test result, after an AI-graded interview answer, in the Otto panel footer, and
	 * the slim once-a-day bar on top of the page.
	 */
	/** Level test result page. */
	LEVEL_TEST("level_test"),
	/** AI interview result (an AI-graded answer). */
	AI_GRADE("ai_grade"),
	/** Footer line of the Otto panel. */
	OTTO("otto"),
	/** The slim top-of-page bar shown on the first visit of the day. */
	DAILY("daily");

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
