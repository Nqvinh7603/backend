package com.vinhnq.api.progress.web;

import com.vinhnq.api.progress.domain.ProgressDocument;
import com.vinhnq.api.shared.error.ProblemWriter;
import com.vinhnq.api.shared.web.BodySizeLimit;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Rejects oversized progress uploads before the body is parsed (Content-Length or counted chunked body, see
 * {@link BodySizeLimit}); {@link ProgressDocument} bounds the parsed document again.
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
		HttpServletRequest checked = BodySizeLimit.enforce(request, response, MAX_BODY_BYTES, problems,
				"Progress payload exceeds " + ProgressDocument.MAX_BYTES / 1024 + " KB");
		if (checked != null) {
			chain.doFilter(checked, response);
		}
	}

}
