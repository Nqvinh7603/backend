package com.vinhnq.api.activation.domain;

import java.util.Arrays;
import java.util.Locale;
import java.util.Optional;
import java.util.regex.Pattern;

/**
 * Steps of the conversion funnel, in funnel order (the admin card shows them in this order). Recorded once per subject
 * (member or guest), event, detail and Vietnam day. Only {@link #UPSELL_SHOWN} and {@link #CHECKOUT_OPENED} may come
 * from the browser; the rest are recorded by the API itself.
 */
public enum FunnelEvent {

	SIGNUP, ONBOARDING_STEP, PRO_TRIAL_USED, UPSELL_SHOWN, CHECKOUT_OPENED, ORDER_CREATED, ORDER_CLAIMED,
	ORDER_CONFIRMED,
	/** Not a funnel step: the one-time re-engagement mail was queued (detail = onboarding step still open). */
	REENGAGE_SENT;

	private static final Pattern DETAIL = Pattern.compile("[a-z0-9_-]{0,32}");

	public String key() {
		return name().toLowerCase(Locale.ROOT);
	}

	public boolean fromBrowser() {
		return this == UPSELL_SHOWN || this == CHECKOUT_OPENED;
	}

	public static Optional<FunnelEvent> fromKey(String key) {
		return Arrays.stream(values()).filter(e -> e.key().equals(key)).findFirst();
	}

	/** Lower-case surface / kind ({@code question}, {@code runner}…); anything else becomes empty. */
	public static String detail(String detail) {
		return detail != null && DETAIL.matcher(detail).matches() ? detail : "";
	}

}
