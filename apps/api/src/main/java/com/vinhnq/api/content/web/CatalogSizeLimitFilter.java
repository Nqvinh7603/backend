package com.vinhnq.api.content.web;

import com.vinhnq.api.shared.error.ProblemWriter;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/** The catalog push (~1,300 items, a few hundred KB) has its own limit; the path is in app.limits.large-body-paths. */
@Component
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class CatalogSizeLimitFilter extends OncePerRequestFilter {

	static final long MAX_BODY_BYTES = 4L * 1024 * 1024;

	private final ProblemWriter problems;

	@Override
	protected boolean shouldNotFilter(HttpServletRequest request) {
		return !InternalContentController.CATALOG_PATH.equals(request.getRequestURI());
	}

	@Override
	protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
			throws ServletException, IOException {
		if (request.getContentLengthLong() > MAX_BODY_BYTES) {
			problems.write(request, response, HttpStatus.CONTENT_TOO_LARGE, "payload_too_large", "Catalog exceeds 4 MB");
			return;
		}
		chain.doFilter(request, response);
	}

}
