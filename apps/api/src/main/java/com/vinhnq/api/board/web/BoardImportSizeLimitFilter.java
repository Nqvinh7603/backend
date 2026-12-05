package com.vinhnq.api.board.web;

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

/**
 * "Import from JSON" may carry a whole board (up to 1000 cards), more than the 64 KB default body limit
 * ({@code app.limits.large-body-paths} lets it through); it gets its own 1 MB cap, checked before parsing.
 */
@Component
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class BoardImportSizeLimitFilter extends OncePerRequestFilter {

	static final long MAX_BYTES = 1024 * 1024;

	private final ProblemWriter problems;

	@Override
	protected boolean shouldNotFilter(HttpServletRequest request) {
		return !BoardController.IMPORT_PATH.equals(request.getRequestURI());
	}

	@Override
	protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
			throws ServletException, IOException {
		if (request.getContentLengthLong() > MAX_BYTES) {
			problems.write(request, response, HttpStatus.CONTENT_TOO_LARGE, "payload_too_large", "Import exceeds 1 MB");
			return;
		}
		chain.doFilter(request, response);
	}

}
