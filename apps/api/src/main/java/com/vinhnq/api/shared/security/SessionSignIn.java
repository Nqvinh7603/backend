package com.vinhnq.api.shared.security;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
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
 * context stored in the session, fresh CSRF token cookie.
 */
@Component
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class SessionSignIn {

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
	}

}
