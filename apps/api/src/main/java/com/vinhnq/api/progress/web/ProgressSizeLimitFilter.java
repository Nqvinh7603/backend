package com.vinhnq.api.progress.web;

import com.vinhnq.api.progress.domain.ProgressDocument;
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
 * Rejects oversized progress uploads before the body is parsed. Chunked bodies without Content-Length are still
 * bounded after parsing by {@link ProgressDocument}.
 */
@Component
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class ProgressSizeLimitFilter extends OncePerRequestFilter {

	private final ProblemWriter problems;

	/** Small allowance for the {"baseVersion":..,"data":..} envelope around the document. */
	private static final long MAX_BODY_BYTES = ProgressDocument.MAX_BYTES + 1024;

	@Override
	protected boolean shouldNotFilter(HttpServletRequest request) {
		return !ProgressController.PATH.equals(request.getRequestURI());
	}

	@Override
	protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
			throws ServletException, IOException {
		if (request.getContentLengthLong() > MAX_BODY_BYTES) {
			problems.write(request, response, HttpStatus.CONTENT_TOO_LARGE, "payload_too_large",
					"Progress payload exceeds " + ProgressDocument.MAX_BYTES / 1024 + " KB");
			return;
		}
		chain.doFilter(request, response);
	}

}
