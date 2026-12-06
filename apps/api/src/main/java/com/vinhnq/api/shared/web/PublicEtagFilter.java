package com.vinhnq.api.shared.web;

import jakarta.servlet.http.HttpServletRequest;
import java.util.List;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.ShallowEtagHeaderFilter;

/**
 * Weak ETags on the public, cacheable reads (comment threads and counts, leaderboard, public profiles, post read totals): a repeat
 * GET with If-None-Match gets 304 without a body. Responses marked {@code no-store} (signed-in readers) are skipped
 * by the filter itself.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 5)
class PublicEtagFilter extends ShallowEtagHeaderFilter {

	private static final List<String> PREFIXES = List.of("/api/comments", "/api/leaderboard", "/api/profiles/", "/api/posts/reads");

	PublicEtagFilter() {
		setWriteWeakETag(true);
	}

	@Override
	protected boolean shouldNotFilter(HttpServletRequest request) {
		String uri = request.getRequestURI();
		return !"GET".equals(request.getMethod()) || PREFIXES.stream().noneMatch(uri::startsWith);
	}

}
