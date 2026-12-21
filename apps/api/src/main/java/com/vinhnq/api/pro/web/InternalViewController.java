package com.vinhnq.api.pro.web;

import com.vinhnq.api.pro.application.PostReadService;
import com.vinhnq.api.pro.application.ViewService;
import com.vinhnq.api.pro.domain.ProException;
import com.vinhnq.api.pro.domain.TrialOutcome;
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

	private final PostReadService posts;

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

	/**
	 * {@code purpose}: "mock" when the answer is revealed inside a timed mock interview; {@code access}: "pro_only" when
	 * no trial may unlock it, "max" when only members who read Max-only questions may (403 max_required for other Pro).
	 */
	record ViewBody(String question, String level, String access, String ip, String country, String userAgent,
			String purpose) {
	}

	/** {@code trial}: opened with a Pro trial use; {@code remaining} trial uses left today (null for Pro). */
	record Allowed(boolean allowed, boolean bypass, int count, int limit, boolean trial, Integer remaining) {
	}

	/**
	 * {@code post}: the slug; {@code access}: "pro_only" (or "max", read as pro_only for posts) when no trial may unlock it; {@code peek}: spend nothing, only
	 * say whether the post is already open (client-side navigation or prefetch).
	 */
	record PostReadBody(String post, String access, Boolean peek) {
	}

	/** {@code pro}: Pro or staff (no trial); otherwise {@code remaining} post trial uses left today. */
	record PostAllowed(boolean allowed, boolean pro, Integer remaining, Integer limit) {
	}

	/**
	 * Called by the web proxy right before it serves the full text of a Pro post (instead of the teaser). 200 allowed,
	 * 403 pro_required (pro_only post, or today's post trial used up), 401 when the cookie is no session.
	 */
	@PostMapping("/api/internal/pro/post-reads")
	ResponseEntity<PostAllowed> readPost(Authentication authentication, @RequestBody PostReadBody body) {
		SessionUser user = user(authentication);
		TrialOutcome outcome = posts.read(user.id(), permissions(authentication), body.post(),
				"pro_only".equals(body.access()) || "max".equals(body.access()), Boolean.TRUE.equals(body.peek()));
		return ResponseEntity.ok()
			.header(HttpHeaders.CACHE_CONTROL, "no-store")
			.body(outcome.pro() ? new PostAllowed(true, true, null, null)
					: new PostAllowed(true, false, outcome.remaining(), outcome.limit()));
	}

	private static SessionUser user(Authentication authentication) {
		if (authentication == null || !(authentication.getPrincipal() instanceof SessionUser user)) {
			throw new ProException(401, "unauthenticated", "Sign in required");
		}
		return user;
	}

	private static Set<Permission> permissions(Authentication authentication) {
		return authentication.getAuthorities()
			.stream()
			.map(GrantedAuthority::getAuthority)
			.filter(a -> a.startsWith(Permission.AUTHORITY_PREFIX))
			.map(a -> Permission.fromKey(a.substring(Permission.AUTHORITY_PREFIX.length())))
			.flatMap(Optional::stream)
			.collect(Collectors.toSet());
	}

	@PostMapping("/api/internal/pro/views")
	ResponseEntity<?> record(Authentication authentication, HttpServletRequest request, @RequestBody ViewBody body) {
		SessionUser user = user(authentication);
		Set<Permission> permissions = permissions(authentication);
		ViewOutcome outcome = views.record(user.id(), permissions, sessionKey(request),
				new ViewRequest(body.question(), body.ip(), body.country(), body.userAgent(), "mock".equals(body.purpose()),
						"pro_only".equals(body.access()), "max".equals(body.access())));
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
