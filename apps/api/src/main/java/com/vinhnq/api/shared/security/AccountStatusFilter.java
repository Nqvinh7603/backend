package com.vinhnq.api.shared.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import java.io.IOException;
import java.util.Optional;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.context.SecurityContextHolderStrategy;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Per request (one query): sets {@code ROLE_<role>} and {@code PERM_<permission>} authorities from the database
 * and drops the session of users
 * who were disabled or deleted, so role and status changes apply on the next request. Any other authentication
 * type (e.g. a pre-upgrade Google token) is signed out and the user logs in again.
 */
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
final class AccountStatusFilter extends OncePerRequestFilter {

	private final SecurityContextHolderStrategy contexts = SecurityContextHolder.getContextHolderStrategy();

	private final AccountLookup accounts;

	@Override
	protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
			throws ServletException, IOException {
		Authentication authentication = contexts.getContext().getAuthentication();
		if (authentication instanceof SessionAuthentication session) {
			refresh(session, request);
		}
		else if (authentication != null && !(authentication instanceof AnonymousAuthenticationToken)) {
			signOut(request);
		}
		chain.doFilter(request, response);
	}

	private void refresh(SessionAuthentication session, HttpServletRequest request) {
		long userId = session.getPrincipal().id();
		Optional<AccountLookup.Account> account = accounts.find(userId);
		if (account.isPresent() && account.get().active()) {
			SecurityContext context = contexts.createEmptyContext();
			context.setAuthentication(SessionAuthentication.of(userId, account.get().role(),
					account.get().permissions()));
			contexts.setContext(context);
		}
		else {
			signOut(request);
		}
	}

	private void signOut(HttpServletRequest request) {
		contexts.clearContext();
		HttpSession session = request.getSession(false);
		if (session != null) {
			session.invalidate();
		}
	}

}
