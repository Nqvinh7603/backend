package com.vinhnq.api.leveltest.web;

import com.vinhnq.api.leveltest.application.LevelTestReferrals;
import com.vinhnq.api.shared.config.AppProperties;
import com.vinhnq.api.shared.security.SessionUser;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.time.Clock;
import java.time.Duration;
import java.util.regex.Pattern;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * First signed-in request that carries the web proxy's {@code sr_ltby} cookie (a shared level test result opened with
 * {@code ?ref=leveltest&by=<id>}): credit a new account to the sharer, then clear the cookie. Runs after Spring
 * Security (plain servlet filter, like the signup source filter); never fails the request.
 */
@Slf4j
@Component
@RequiredArgsConstructor
class LevelTestReferralFilter extends OncePerRequestFilter {

	static final String COOKIE = "sr_ltby";

	private static final Pattern ID = Pattern.compile("[a-z0-9]{6,16}");

	private final LevelTestReferrals referrals;

	private final AppProperties app;

	private final Clock clock;

	@Override
	protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
			throws ServletException, IOException {
		String by = cookie(request);
		Authentication auth = SecurityContextHolder.getContext().getAuthentication();
		if (by != null && auth != null && auth.getPrincipal() instanceof SessionUser user) {
			if (ID.matcher(by).matches()) {
				try {
					referrals.credit(user.id(), by, clock.instant());
				}
				catch (RuntimeException ex) {
					log.warn("level test referral not stored for user {}", user.id(), ex);
				}
			}
			response.addHeader(HttpHeaders.SET_COOKIE, ResponseCookie.from(COOKIE, "")
				.path("/")
				.maxAge(Duration.ZERO)
				.httpOnly(true)
				.secure(app.cookieSecure())
				.sameSite("Lax")
				.build()
				.toString());
		}
		chain.doFilter(request, response);
	}

	private static String cookie(HttpServletRequest request) {
		if (request.getCookies() == null) {
			return null;
		}
		for (Cookie cookie : request.getCookies()) {
			if (COOKIE.equals(cookie.getName())) {
				return cookie.getValue();
			}
		}
		return null;
	}

}
