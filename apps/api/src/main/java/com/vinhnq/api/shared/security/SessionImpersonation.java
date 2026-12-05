package com.vinhnq.api.shared.security;

import com.vinhnq.api.shared.config.AppProperties;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import java.time.Clock;
import java.time.Instant;
import java.util.Optional;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.security.web.csrf.CsrfTokenRepository;
import org.springframework.stereotype.Component;

/**
 * Impersonation state inside the owner's own session: three plain attributes ({@code impersonator_id}, the target
 * and the start time). The stored security context stays the owner's, so Spring Session keeps indexing the session
 * under the owner (sign-out-everywhere and disabling the owner still reach it) and the owner's other sessions are
 * untouched. Start and stop rotate the session id and the CSRF token (fixation), and set or clear the
 * {@code sr_imp} marker cookie, which only tells the web proxy not to count landings for this browser.
 */
@Component
public class SessionImpersonation {

	public static final String OWNER_ATTRIBUTE = "impersonator_id";

	public static final String TARGET_ATTRIBUTE = "impersonation_target_id";

	public static final String STARTED_ATTRIBUTE = "impersonation_started_at";

	public static final String MARKER_COOKIE = "sr_imp";

	private final CsrfTokenRepository csrfTokens;

	private final Clock clock;

	private final boolean secureCookie;

	SessionImpersonation(CsrfTokenRepository csrfTokens, Clock clock, AppProperties app) {
		this.csrfTokens = csrfTokens;
		this.clock = clock;
		this.secureCookie = app.cookieSecure();
	}

	public Instant now() {
		return clock.instant();
	}

	/** Switches this session to act as {@code targetId}; the caller has checked the owner and the target. */
	public Impersonation begin(long ownerId, long targetId, HttpServletRequest request, HttpServletResponse response) {
		Impersonation impersonation = new Impersonation(ownerId, targetId, now());
		request.changeSessionId();
		HttpSession session = request.getSession();
		session.setAttribute(OWNER_ATTRIBUTE, ownerId);
		session.setAttribute(TARGET_ATTRIBUTE, targetId);
		session.setAttribute(STARTED_ATTRIBUTE, impersonation.startedAt().toEpochMilli());
		rotateCsrf(request, response);
		marker(response, Impersonation.TTL.toSeconds());
		return impersonation;
	}

	/** What the session holds, whether or not it is still valid. A half-written state is dropped. */
	public Optional<Impersonation> stored(HttpServletRequest request) {
		HttpSession session = request.getSession(false);
		if (session == null) {
			return Optional.empty();
		}
		Object owner = session.getAttribute(OWNER_ATTRIBUTE);
		Object target = session.getAttribute(TARGET_ATTRIBUTE);
		Object started = session.getAttribute(STARTED_ATTRIBUTE);
		if (owner instanceof Long o && target instanceof Long t && started instanceof Long s) {
			return Optional.of(new Impersonation(o, t, Instant.ofEpochMilli(s)));
		}
		if (owner != null || target != null || started != null) {
			clearAttributes(session);
		}
		return Optional.empty();
	}

	/** Back to the owner: attributes removed, new session id, new CSRF token, marker cookie cleared. */
	public void end(HttpServletRequest request, HttpServletResponse response) {
		HttpSession session = request.getSession(false);
		if (session == null) {
			return;
		}
		clearAttributes(session);
		request.changeSessionId();
		rotateCsrf(request, response);
		marker(response, 0);
	}

	/** A fresh sign-in in this session never inherits an impersonation (see {@link SessionSignIn}). */
	static void clearAttributes(HttpSession session) {
		session.removeAttribute(OWNER_ATTRIBUTE);
		session.removeAttribute(TARGET_ATTRIBUTE);
		session.removeAttribute(STARTED_ATTRIBUTE);
	}

	private void rotateCsrf(HttpServletRequest request, HttpServletResponse response) {
		csrfTokens.saveToken(csrfTokens.generateToken(request), request, response);
	}

	private void marker(HttpServletResponse response, long maxAgeSeconds) {
		ResponseCookie cookie = ResponseCookie.from(MARKER_COOKIE, maxAgeSeconds > 0 ? "1" : "")
			.path("/")
			.sameSite("Lax")
			.secure(secureCookie)
			.maxAge(maxAgeSeconds)
			.build();
		response.addHeader(HttpHeaders.SET_COOKIE, cookie.toString());
	}

}
