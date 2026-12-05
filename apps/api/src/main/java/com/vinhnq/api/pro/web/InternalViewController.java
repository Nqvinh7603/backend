package com.vinhnq.api.pro.web;

import com.vinhnq.api.pro.application.ViewService;
import com.vinhnq.api.pro.domain.ProException;
import com.vinhnq.api.pro.domain.ViewOutcome;
import com.vinhnq.api.pro.domain.ViewRequest;
import com.vinhnq.api.rbac.domain.Permission;
import com.vinhnq.api.shared.error.Problems;
import com.vinhnq.api.shared.security.SessionUser;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;
import java.time.Duration;
import java.time.Instant;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/**
 * Called by the web proxy (X-Content-Token) right before it serves the full answer of a Pro question, with the
 * reader's SESSION cookie forwarded: counts the view against the daily limit and logs it. 200 allowed, 403
 * pro_required, 429 daily_limit (with resetAt and Retry-After), 401 when the cookie is no session.
 */
@RestController
@Tag(name = "Internal: Pro", description = "View counting for the web proxy")
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class InternalViewController {

	private final ViewService views;

	/** The servlet session id, else the raw SESSION cookie (same identity: Spring Session encodes the id in it). */
	private static String sessionKey(HttpServletRequest request) {
		HttpSession session = request.getSession(false);
		if (session != null) {
			return session.getId();
		}
		if (request.getCookies() != null) {
			for (Cookie cookie : request.getCookies()) {
				if ("SESSION".equals(cookie.getName())) {
					return cookie.getValue();
				}
			}
		}
		return null;
	}

	/** {@code purpose}: "mock" when the answer is revealed inside a timed mock interview. */
	record ViewBody(String question, String level, String access, String ip, String country, String userAgent,
			String purpose) {
	}

	/** {@code trial}: opened with a Pro trial use; {@code remaining} trial uses left today (null for Pro). */
	record Allowed(boolean allowed, boolean bypass, int count, int limit, boolean trial, Integer remaining) {
	}

	@PostMapping("/api/internal/pro/views")
	ResponseEntity<?> record(Authentication authentication, HttpServletRequest request, @RequestBody ViewBody body) {
		if (authentication == null || !(authentication.getPrincipal() instanceof SessionUser user)) {
			throw new ProException(401, "unauthenticated", "Sign in required");
		}
		Set<Permission> permissions = authentication.getAuthorities()
			.stream()
			.map(GrantedAuthority::getAuthority)
			.filter(a -> a.startsWith(Permission.AUTHORITY_PREFIX))
			.map(a -> Permission.fromKey(a.substring(Permission.AUTHORITY_PREFIX.length())))
			.flatMap(Optional::stream)
			.collect(Collectors.toSet());
		ViewOutcome outcome = views.record(user.id(), permissions, sessionKey(request),
				new ViewRequest(body.question(), body.ip(), body.country(), body.userAgent(), "mock".equals(body.purpose())));
		if (outcome.allowed()) {
			return ResponseEntity.ok()
				.header(HttpHeaders.CACHE_CONTROL, "no-store")
				.body(new Allowed(true, outcome.bypass(), outcome.count(), outcome.limit(), outcome.trial(),
						outcome.trial() ? Math.max(0, outcome.limit() - outcome.count()) : null));
		}
		ProblemDetail problem = Problems.of(HttpStatus.TOO_MANY_REQUESTS, "daily_limit",
				"Daily limit of " + outcome.limit() + " Pro answers reached");
		problem.setProperty("resetAt", outcome.resetAt().toString());
		problem.setProperty("limit", outcome.limit());
		long retry = Math.max(1, Duration.between(Instant.now(), outcome.resetAt()).toSeconds());
		return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
			.header(HttpHeaders.RETRY_AFTER, String.valueOf(retry))
			.header(HttpHeaders.CACHE_CONTROL, "no-store")
			.body(problem);
	}

}
