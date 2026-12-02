package com.vinhnq.api.acquisition.web;

import com.vinhnq.api.acquisition.application.AcquisitionService;
import com.vinhnq.api.shared.config.AppProperties;
import com.vinhnq.api.shared.security.SessionUser;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.time.Duration;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * First signed-in request that still carries the web proxy's {@code sr_src} cookie: store that source for the member
 * (only if the account is new, see AcquisitionRepository) and replace the cookie with the marker {@code -}, so this runs
 * once per browser and the proxy does not count the browser as a new landing again. Runs after Spring Security
 * (plain servlet filter), so the session principal is known; never fails the request.
 */
@Slf4j
@Component
@RequiredArgsConstructor
class SignupSourceFilter extends OncePerRequestFilter {

	static final String COOKIE = "sr_src";

	static final String DONE = "-";

	private final AcquisitionService acquisition;

	private final AppProperties app;

	@Override
	protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
			throws ServletException, IOException {
		String source = cookie(request);
		Authentication auth = SecurityContextHolder.getContext().getAuthentication();
		if (source != null && !DONE.equals(source) && auth != null && auth.getPrincipal() instanceof SessionUser user) {
			try {
				acquisition.attribute(user.id(), source);
			}
			catch (RuntimeException ex) {
				log.warn("signup source not stored for user {}", user.id(), ex);
			}
			response.addHeader(HttpHeaders.SET_COOKIE, ResponseCookie.from(COOKIE, DONE)
				.path("/")
				.maxAge(Duration.ofDays(30))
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
