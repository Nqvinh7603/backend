package com.vinhnq.api.shared.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import java.io.IOException;
import java.util.List;
import java.util.Optional;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.context.SecurityContextHolderStrategy;
import org.springframework.security.oauth2.client.authentication.OAuth2AuthenticationToken;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Per request (one indexed lookup): replaces the Google authorities with {@code ROLE_<role>} from the database, and
 * drops the session of users who were disabled or deleted. Role changes therefore apply on the next request.
 */
final class AccountStatusFilter extends OncePerRequestFilter {

	private final SecurityContextHolderStrategy contexts = SecurityContextHolder.getContextHolderStrategy();

	private final AccountLookup accounts;

	AccountStatusFilter(AccountLookup accounts) {
		this.accounts = accounts;
	}

	@Override
	protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
			throws ServletException, IOException {
		if (contexts.getContext().getAuthentication() instanceof OAuth2AuthenticationToken token) {
			Optional<AccountLookup.Account> account = accounts.find(token.getName());
			if (account.isPresent() && account.get().active()) {
				contexts.setContext(contextWithRole(token, account.get().role()));
			}
			else {
				signOut(request);
			}
		}
		chain.doFilter(request, response);
	}

	private SecurityContext contextWithRole(OAuth2AuthenticationToken token, String role) {
		Authentication withRole = new OAuth2AuthenticationToken(token.getPrincipal(),
				List.of(new SimpleGrantedAuthority("ROLE_" + role)), token.getAuthorizedClientRegistrationId());
		SecurityContext context = contexts.createEmptyContext();
		context.setAuthentication(withRole);
		return context;
	}

	private void signOut(HttpServletRequest request) {
		contexts.clearContext();
		HttpSession session = request.getSession(false);
		if (session != null) {
			session.invalidate();
		}
	}

}
