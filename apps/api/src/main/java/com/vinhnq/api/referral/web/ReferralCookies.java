package com.vinhnq.api.referral.web;

import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;

/**
 * Cookies of the referral program. {@code sr_rf}: the referral code of the link this browser arrived with (set by the
 * web proxy, 30 days). {@code sr_rr}: "a referrer uses this browser", the code of the member who opened their invite
 * page here (1 year); signing up a second account in that browser with the same code is a self-referral.
 */
final class ReferralCookies {

	static final String REFERRAL = "sr_rf";

	static final String REFERRER = "sr_rr";

	private ReferralCookies() {
	}

	static String value(HttpServletRequest request, String name) {
		if (request == null || request.getCookies() == null) {
			return null;
		}
		for (Cookie cookie : request.getCookies()) {
			if (name.equals(cookie.getName())) {
				return cookie.getValue();
			}
		}
		return null;
	}

}
