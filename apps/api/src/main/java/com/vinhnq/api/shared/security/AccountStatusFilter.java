package com.vinhnq.api.shared.security;

import com.vinhnq.api.shared.error.ProblemWriter;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import java.io.IOException;
import java.util.Optional;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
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
 * <p>
 * Impersonation ({@link SessionImpersonation}): when the session holds one, still owned by this (active OWNER)
 * principal, not expired and with a still-eligible member, the request runs as the member with the impersonation
 * attached; otherwise it is ended (audited) and the request runs as the owner. Then {@link ImpersonationRules}
 * blocks what an owner must not do in the member's name, and writes are audited. Only the request's context
 * changes; the stored context is never rewritten (Spring Security saves it explicitly, at sign-in only).
 */
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
final class AccountStatusFilter extends OncePerRequestFilter {

	/** Set on the response that reverted an impersonation (expired or no longer valid). */
	static final String ENDED_HEADER = "X-Impersonation-Ended";

	private final SecurityContextHolderStrategy contexts = SecurityContextHolder.getContextHolderStrategy();

	private final AccountLookup accounts;

	private final SessionImpersonation impersonations;

	private final ImpersonationAudit audit;

	private final ProblemWriter problems;

	@Override
	protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
			throws ServletException, IOException {
		Authentication authentication = contexts.getContext().getAuthentication();
		if (authentication instanceof SessionAuthentication session && session.impersonation() == null) {
			refresh(session, request, response);
		}
		else if (authentication != null && !(authentication instanceof AnonymousAuthenticationToken)) {
			// Includes a stored impersonated authentication, which no code path writes: never trust one.
			signOut(request);
		}
		Optional<Impersonation> acting = Impersonation.current();
		if (acting.isPresent() && !admit(acting.get(), request, response)) {
			return;
		}
		chain.doFilter(request, response);
	}

	private void refresh(SessionAuthentication session, HttpServletRequest request, HttpServletResponse response) {
		long userId = session.getPrincipal().id();
		Optional<AccountLookup.Account> account = accounts.find(userId);
		if (account.isEmpty() || !account.get().active()) {
			signOut(request);
			return;
		}
		SessionAuthentication effective = SessionAuthentication.of(userId, account.get().role(),
				account.get().permissions());
		Optional<Impersonation> stored = impersonations.stored(request);
		if (stored.isPresent()) {
			effective = impersonated(stored.get(), userId, account.get(), request, response).orElse(effective);
		}
		SecurityContext context = contexts.createEmptyContext();
		context.setAuthentication(effective);
		contexts.setContext(context);
	}

	private Optional<SessionAuthentication> impersonated(Impersonation stored, long userId,
			AccountLookup.Account owner, HttpServletRequest request, HttpServletResponse response) {
		Optional<AccountLookup.Account> target = accounts.find(stored.targetId());
		String reason = null;
		if (stored.ownerId() != userId || !ImpersonationRules.isOwner(owner) || target.isEmpty()
				|| !ImpersonationRules.isEligibleTarget(target.get())) {
			reason = ImpersonationAudit.INVALID;
		}
		else if (stored.expiredAt(impersonations.now())) {
			reason = ImpersonationAudit.EXPIRED;
		}
		if (reason != null) {
			impersonations.end(request, response);
			response.setHeader(ENDED_HEADER, reason);
			audit.ended(stored, reason);
			return Optional.empty();
		}
		return Optional.of(SessionAuthentication.impersonating(stored, target.get().role(), target.get().permissions()));
	}

	/** False when the request was answered here (blocked). */
	private boolean admit(Impersonation impersonation, HttpServletRequest request, HttpServletResponse response)
			throws IOException {
		String method = request.getMethod();
		String path = request.getRequestURI().substring(request.getContextPath().length());
		boolean blocked = ImpersonationRules.isBlocked(method, path);
		if (ImpersonationRules.isAudited(method, path, blocked)) {
			audit.write(impersonation, method, path, blocked);
		}
		if (blocked) {
			problems.write(request, response, HttpStatus.FORBIDDEN, "impersonation_blocked",
					"Not allowed while signed in as another user");
			return false;
		}
		return true;
	}

	private void signOut(HttpServletRequest request) {
		contexts.clearContext();
		HttpSession session = request.getSession(false);
		if (session != null) {
			session.invalidate();
		}
	}

}
