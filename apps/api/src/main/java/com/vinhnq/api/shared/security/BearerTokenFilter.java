package com.vinhnq.api.shared.security;

import com.vinhnq.api.shared.error.ProblemWriter;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.Optional;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.context.SecurityContextHolderStrategy;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * IDE plugins (IntelliJ, VS Code) call /api/code/** with {@code Authorization: Bearer sr_…}. Only there: on any other
 * path the header is ignored, so a token can read exercises and queue runs but never touch the account. A bad token
 * is a 401 straight away (no fallback to a cookie). The context lives for this request only (nothing is saved to a
 * session); AccountStatusFilter then loads role/permissions and drops disabled accounts as for a session.
 */
final class BearerTokenFilter extends OncePerRequestFilter {

	static final String SCOPE = "/api/code/";

	private final SecurityContextHolderStrategy contexts = SecurityContextHolder.getContextHolderStrategy();

	private final BearerTokenLookup tokens;

	private final ProblemWriter problems;

	BearerTokenFilter(BearerTokenLookup tokens, ProblemWriter problems) {
		this.tokens = tokens;
		this.problems = problems;
	}

	/** The request carries a bearer token on the one path that accepts it (also used to skip CSRF there). */
	static boolean isBearerRequest(HttpServletRequest request) {
		String header = request.getHeader(HttpHeaders.AUTHORIZATION);
		return header != null && header.regionMatches(true, 0, "Bearer ", 0, 7)
				&& request.getRequestURI().startsWith(SCOPE);
	}

	@Override
	protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
			throws ServletException, IOException {
		if (!isBearerRequest(request)) {
			chain.doFilter(request, response);
			return;
		}
		String token = request.getHeader(HttpHeaders.AUTHORIZATION).substring(7).strip();
		Optional<Long> owner = tokens.ownerOf(token);
		if (owner.isEmpty()) {
			problems.write(request, response, HttpStatus.UNAUTHORIZED, "unauthenticated", "Invalid or expired token");
			return;
		}
		// Role and permissions are filled in from the database by AccountStatusFilter, like for a session.
		SecurityContext context = contexts.createEmptyContext();
		context.setAuthentication(SessionAuthentication.of(owner.get(), "MEMBER"));
		contexts.setContext(context);
		try {
			chain.doFilter(request, response);
		}
		finally {
			contexts.clearContext();
		}
	}

}
