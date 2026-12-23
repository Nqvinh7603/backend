package com.vinhnq.api.activation.domain;

import java.util.Arrays;
import java.util.Locale;
import java.util.Optional;
import java.util.regex.Pattern;

/**
 * Steps of the conversion funnel, in funnel order (the admin card shows them in this order). Recorded once per subject
 * (member or guest), event, detail and Vietnam day. Only {@link #UPSELL_SHOWN}, {@link #CHECKOUT_OPENED}, the four
 * checkout steps, the two daily-challenge views, the two first-session steps, the Discord click, the first key card and
 * the starter-mail click may come from the browser (and the quick-test, night-shift, job-ad and mentor-page events from
 * guests); the rest are recorded by the API itself.
 */
public enum FunnelEvent {

	SIGNUP, ONBOARDING_STEP, PRO_TRIAL_USED, UPSELL_SHOWN, CHECKOUT_OPENED,
	/** Checkout (07/12/2026), from the browser: a plan was picked (detail = plan code, lower case). */
	CHECKOUT_PLAN_SELECTED,
	/** Checkout, from the browser: the VietQR of an order was on screen (detail = plan code). */
	CHECKOUT_QR_SHOWN,
	/** Checkout, from the browser: a payment field was copied (detail = memo | amount | account). */
	CHECKOUT_COPIED,
	/** Checkout, from the browser: the page was left with an unpaid order (detail = last step reached). */
	CHECKOUT_LEFT,
	/**
	 * Checkout, from the browser (13/12/2026): the one-tap question shown when a member leaves checkout after seeing
	 * the QR (detail = expensive | not_now | no_trust | payment_error | other). Not a funnel step.
	 */
	CHECKOUT_EXIT_REASON,
	/**
	 * Checkout, from the browser (20/12/2026): a cheaper Pro plan was suggested under the QR of an order of 99k or more
	 * (detail = suggested plan code, lower case). Not a funnel step.
	 */
	CHECKOUT_FALLBACK_SHOWN,
	/** Checkout, from the browser: the suggested cheaper plan was picked (detail = plan code, lower case). */
	CHECKOUT_FALLBACK_CLICKED,
	/**
	 * Checkout, from the browser (21/12/2026): a member with more than 30 days of paid Pro left was offered Pro Max
	 * (detail = primary | secondary). Not a funnel step.
	 */
	CHECKOUT_MAX_STEER_SHOWN,
	/** Checkout, from the browser: that Pro Max offer was taken (detail = primary | secondary). */
	CHECKOUT_MAX_STEER_CLICKED,
	ORDER_CREATED, ORDER_CLAIMED, ORDER_CONFIRMED,
	/** Not a funnel step: the one-time re-engagement mail was queued (detail = onboarding step still open). */
	REENGAGE_SENT,
	/** Not a funnel step: today's challenge was shown (detail = home | page | guest). */
	CHALLENGE_VIEWED,
	/** Not a funnel step: a member did today's challenge (detail = quiz | code), recorded by the API. */
	CHALLENGE_DONE,
	/** Not a funnel step: the weekly challenge ranking was opened. */
	RANKING_VIEWED,
	/** The welcome step (/welcome/) was shown to a new member. */
	WELCOME_SHOWN,
	/** The new member picked a level on the welcome step (detail = junior | middle | senior). */
	WELCOME_LEVEL,
	/** From the browser (07/12/2026): the first guided session after sign-up opened (detail = level). */
	ACTIVATION_STARTED,
	/** From the browser: the first session's 3 key cards and quiz were done (detail = level). */
	ACTIVATION_COMPLETED,
	/** Not a funnel step (08/12/2026): a Pro gift code was redeemed (detail = the code, lower case). */
	GIFT_REDEEMED,
	/** Not a funnel step: a gift code's Pro was unlocked after the member learned enough (detail = the code). */
	GIFT_UNLOCKED,
	/** Not a funnel step: a gift-code reservation expired unlocked (detail = the code). */
	GIFT_EXPIRED,
	/** Not a funnel step, from the browser (08/12/2026): the Discord invite was clicked (detail = the surface, CommunityClick). */
	COMMUNITY_CLICKED,
	/** Not a funnel step (09/12/2026): a member started the level test (detail = free | pro), by the API. */
	LEVEL_TEST_STARTED,
	/** Not a funnel step: a level test was finished (detail = junior | middle | senior), by the API. */
	LEVEL_TEST_FINISHED,
	/** Not a funnel step: a level test result was shared for the first time (detail = free | pro), by the API. */
	LEVEL_TEST_SHARED,
	/** Not a funnel step: a new account came from a shared level test result (detail = shared_link), by the API. */
	LEVEL_TEST_SIGNUP,
	/** Not a funnel step (22/12/2026), guests only: the first question of the 8-question quick test was answered. */
	QUICK_TEST_STARTED,
	/** Guests only: the quick test was finished (detail = junior | middle, the estimated level). */
	QUICK_TEST_FINISHED,
	/** Guests only: the share button of the quick result was used. */
	QUICK_TEST_SHARED,
	/** Not a funnel step (24/12/2026), guests only: the first PR of the "Christmas Eve on call" game was decided. */
	NIGHT_SHIFT_STARTED,
	/** Guests only: a shift of that game was finished. */
	NIGHT_SHIFT_FINISHED,
	/** Guests only: the share button of that game was used. */
	NIGHT_SHIFT_SHARED,
	/**
	 * Not a funnel step, from the browser, guests and members (23/12/2026): a job ad was turned into a study plan on
	 * /jd/ (detail = level the ad asks for: junior | middle | senior). The ad itself never leaves the browser.
	 */
	JD_READ,
	/** From the browser: "save this plan" was used there (a member's plan is saved, a guest goes to sign up). */
	JD_SAVED,
	/** From the browser: the link of such a plan was copied. */
	JD_SHARED,
	/** Not a funnel step, from the browser, guests and members (23/12/2026): the Mentor 1:1 page /mentor/ was opened. */
	MENTOR_VIEWED,
	/** From the browser: the request form of that page was sent (the request itself is a bug_report row, kind MENTOR). */
	MENTOR_SENT,
	/** The new member finished (detail = done) or skipped (detail = skipped) the mandatory onboarding flow (09/12/2026). */
	ONBOARDING_DONE,
	/** From the browser: the first key card was graded in the onboarding flow (detail = remembered | again). */
	FIRST_CARD_LEARNED,
	/** Not a funnel step: the Day-1 / Day-3 "3 câu hôm nay" mail was queued (detail = day1 | day3). */
	STARTER_MAIL_SENT,
	/** From the browser: a member opened a link of that mail (detail = day1 | day3). */
	STARTER_MAIL_CLICKED,
	/**
	 * Not a funnel step, from the browser (13/12/2026): the "Thử AI chấm câu này" card of a question page was shown to a
	 * member (detail = free | pro | max).
	 */
	AI_CARD_VIEWED,
	/** From the browser: an answer was sent from that card (detail = the member's AI tier, lower case). */
	AI_CARD_SUBMITTED,
	/** From the browser: the card's upsell was clicked (detail = quota | question | follow_up). */
	AI_CARD_UPSELL_CLICKED,
	/**
	 * Not a funnel step (13/12/2026): a member made a public result card /s/&lt;id&gt; (detail = ai_grade | level_test),
	 * by the API; sharing the same result again does not count.
	 */
	SHARE_CREATED,
	/** A visitor opened a result card (detail = ai_grade | level_test), reported by the web proxy for guests. */
	SHARE_VIEWED,
	/** A member was active again on the Vietnam day after the one they signed up on (recorded by an hourly job). */
	RETURNED_DAY2;

	private static final Pattern DETAIL = Pattern.compile("[a-z0-9_-]{0,32}");

	public String key() {
		return name().toLowerCase(Locale.ROOT);
	}

	public boolean fromBrowser() {
		return this == UPSELL_SHOWN || this == CHECKOUT_OPENED || this == CHALLENGE_VIEWED || this == RANKING_VIEWED
				|| this == CHECKOUT_PLAN_SELECTED || this == CHECKOUT_QR_SHOWN || this == CHECKOUT_COPIED
				|| this == CHECKOUT_LEFT || this == CHECKOUT_EXIT_REASON || this == CHECKOUT_FALLBACK_SHOWN
				|| this == CHECKOUT_FALLBACK_CLICKED || this == CHECKOUT_MAX_STEER_SHOWN
				|| this == CHECKOUT_MAX_STEER_CLICKED || this == ACTIVATION_STARTED || this == ACTIVATION_COMPLETED
				|| this == COMMUNITY_CLICKED || this == FIRST_CARD_LEARNED || this == STARTER_MAIL_CLICKED
				|| this == AI_CARD_VIEWED || this == AI_CARD_SUBMITTED || this == AI_CARD_UPSELL_CLICKED
				|| this == JD_READ || this == JD_SAVED || this == JD_SHARED || this == MENTOR_VIEWED
				|| this == MENTOR_SENT;
	}

	/** May be reported without a session ({@code POST /api/funnel/guest}). */
	public boolean fromGuestBrowser() {
		return this == QUICK_TEST_STARTED || this == QUICK_TEST_FINISHED || this == QUICK_TEST_SHARED
				|| this == NIGHT_SHIFT_STARTED || this == NIGHT_SHIFT_FINISHED || this == NIGHT_SHIFT_SHARED
				|| this == JD_READ || this == JD_SAVED || this == JD_SHARED || this == MENTOR_VIEWED
				|| this == MENTOR_SENT;
	}

	public static Optional<FunnelEvent> fromKey(String key) {
		return Arrays.stream(values()).filter(e -> e.key().equals(key)).findFirst();
	}

	/** Lower-case surface / kind ({@code question}, {@code runner}…); anything else becomes empty. */
	public static String detail(String detail) {
		return detail != null && DETAIL.matcher(detail).matches() ? detail : "";
	}

}
