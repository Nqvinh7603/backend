package com.vinhnq.api.shared.web;

import com.vinhnq.api.shared.config.LimitsProperties;
import com.vinhnq.api.shared.error.ProblemWriter;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * 413 for bodies whose Content-Length exceeds {@code app.limits.max-body} (paths in
 * {@code app.limits.large-body-paths} enforce their own limit). Chunked bodies are bounded by Tomcat's limits.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 1)
class RequestSizeLimitFilter extends OncePerRequestFilter {

	private final LimitsProperties limits;

	private final ProblemWriter problems;

	RequestSizeLimitFilter(LimitsProperties limits, ProblemWriter problems) {
		this.limits = limits;
		this.problems = problems;
	}

	@Override
	protected boolean shouldNotFilter(HttpServletRequest request) {
		return limits.largeBodyPaths().contains(request.getRequestURI());
	}

	@Override
	protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
			throws ServletException, IOException {
		if (request.getContentLengthLong() > limits.maxBody().toBytes()) {
			problems.write(request, response, HttpStatus.CONTENT_TOO_LARGE, "payload_too_large",
					"Request body exceeds " + limits.maxBody().toKilobytes() + " KB");
			return;
		}
		chain.doFilter(request, response);
	}

}
