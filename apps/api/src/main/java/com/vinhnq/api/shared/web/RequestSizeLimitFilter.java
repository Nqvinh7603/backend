package com.vinhnq.api.shared.web;

import com.vinhnq.api.shared.config.LimitsProperties;
import com.vinhnq.api.shared.error.ProblemWriter;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * 413 for bodies over {@code app.limits.max-body}, by Content-Length or, for chunked bodies, by counting while
 * buffering ({@link BodySizeLimit}). Paths in {@code app.limits.large-body-paths} enforce their own limit.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 1)
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class RequestSizeLimitFilter extends OncePerRequestFilter {

	private final LimitsProperties limits;

	private final ProblemWriter problems;

	@Override
	protected boolean shouldNotFilter(HttpServletRequest request) {
		return limits.largeBodyPaths().contains(request.getRequestURI());
	}

	@Override
	protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
			throws ServletException, IOException {
		HttpServletRequest checked = BodySizeLimit.enforce(request, response, limits.maxBody().toBytes(), problems,
				"Request body exceeds " + limits.maxBody().toKilobytes() + " KB");
		if (checked != null) {
			chain.doFilter(checked, response);
		}
	}

}
