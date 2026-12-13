package com.vinhnq.api.shared.security;

import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.util.Arrays;
import java.util.List;
import java.util.regex.Pattern;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.security.web.csrf.CsrfTokenRepository;

/**
 * The public reads a CDN may cache (comment threads and counts, public profiles, leaderboard, daily challenge, post read totals, level test results, result cards) must not carry a
 * Set-Cookie when the request has no session. CsrfFilter loads a token on every request, so the cookie repository
 * is wrapped: on those reads the token is generated but never written. Nothing else changes: every unsafe method is
 * still checked by CsrfFilter, and browsers get the XSRF-TOKEN cookie from any other API call ({@code /api/me} runs
 * on every page).
 */
final class CacheablePublicReads {

	static final String SESSION_COOKIE = "SESSION";

	private static final List<Pattern> PATHS = List.of(Pattern.compile("^/api/comments/?$"),
			Pattern.compile("^/api/comments/count/?$"), Pattern.compile("^/api/comments/\\d+/replies/?$"),
			Pattern.compile("^/api/leaderboard/?$"), Pattern.compile("^/api/profiles/[^/]+/?$"),
			Pattern.compile("^/api/challenge/(today|ranking)/?$"),
			Pattern.compile("^/api/posts/reads/?$"),
			Pattern.compile("^/api/level-test/results/[a-z0-9]+/?$"), Pattern.compile("^/api/level-test/enabled/?$"),
			Pattern.compile("^/api/shares/[a-z0-9]+/?$"),
			Pattern.compile("^/api/features/launched/?$"),
			// Not cached (no-store), but a guest clicking the Discord link must get no cookie at all.
			Pattern.compile("^/api/go/discord/?$"));

	private CacheablePublicReads() {
	}

	static boolean isAnonymousCacheableRead(HttpServletRequest request) {
		if (!"GET".equals(request.getMethod()) && !"HEAD".equals(request.getMethod())) {
			return false;
		}
		Cookie[] cookies = request.getCookies();
		if (cookies != null && Arrays.stream(cookies).anyMatch(c -> SESSION_COOKIE.equals(c.getName()))) {
			return false;
		}
		String uri = request.getRequestURI();
		return PATHS.stream().anyMatch(p -> p.matcher(uri).matches());
	}

	/** A repository that never writes the cookie on anonymous cacheable reads. */
	static CsrfTokenRepository withoutCookieOnCacheableReads(CsrfTokenRepository delegate) {
		return new CsrfTokenRepository() {

			@Override
			public CsrfToken generateToken(HttpServletRequest request) {
				return delegate.generateToken(request);
			}

			@Override
			public void saveToken(CsrfToken token, HttpServletRequest request, HttpServletResponse response) {
				if (!isAnonymousCacheableRead(request)) {
					delegate.saveToken(token, request, response);
				}
			}

			@Override
			public CsrfToken loadToken(HttpServletRequest request) {
				return delegate.loadToken(request);
			}

		};
	}

}
