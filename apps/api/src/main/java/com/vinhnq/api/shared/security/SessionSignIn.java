package com.vinhnq.api.shared.security;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import java.time.Duration;
import java.time.Instant;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.context.SecurityContextHolderStrategy;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.security.web.csrf.CsrfTokenRepository;
import org.springframework.stereotype.Component;

/**
 * Establishes a signed-in session for a user (all login methods end here): new session id (fixation), security
 * context stored in the session, fresh CSRF token cookie, and the sign-in time ({@link #SIGNED_IN_AT}) so a sensitive
 * action (account deletion) can ask for a recent sign-in.
 */
@Component
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class SessionSignIn {

	/** Session attribute: epoch millis of the sign-in that created this session. */
	public static final String SIGNED_IN_AT = "sr.signedInAt";

	private final SecurityContextHolderStrategy contexts = SecurityContextHolder.getContextHolderStrategy();

	private final SecurityContextRepository contextRepository = new HttpSessionSecurityContextRepository();

	private final CsrfTokenRepository csrfTokens;

	/** @param role role name without the {@code ROLE_} prefix */
	public void signIn(long userId, String role, HttpServletRequest request, HttpServletResponse response) {
		if (request.getSession(false) != null) {
			SessionImpersonation.clearAttributes(request.getSession(false));
			request.changeSessionId();
		}
		SecurityContext context = contexts.createEmptyContext();
		context.setAuthentication(SessionAuthentication.of(userId, role));
		contexts.setContext(context);
		contextRepository.saveContext(context, request, response);
		csrfTokens.saveToken(csrfTokens.generateToken(request), request, response);
		request.getSession().setAttribute(SIGNED_IN_AT, System.currentTimeMillis());
	}

	/** Whether the session's user signed in (Google or password) within {@code maxAge} of {@code now}. */
	public static boolean signedInWithin(HttpServletRequest request, Duration maxAge, Instant now) {
		HttpSession session = request.getSession(false);
		if (session == null || !(session.getAttribute(SIGNED_IN_AT) instanceof Long at)) {
			return false;
		}
		Instant signedIn = Instant.ofEpochMilli(at);
		return !signedIn.isAfter(now) && !signedIn.plus(maxAge).isBefore(now);
	}

}
