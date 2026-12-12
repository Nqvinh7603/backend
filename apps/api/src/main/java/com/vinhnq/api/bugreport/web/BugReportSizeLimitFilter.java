package com.vinhnq.api.bugreport.web;

import com.vinhnq.api.bugreport.domain.BugReportLimits;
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
 * A report may carry a 2 MB screenshot as base64, more than the 64 KB default body limit
 * ({@code app.limits.large-body-paths} lets the path through); it gets its own 3 MB cap, checked before parsing.
 */
@Component
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class BugReportSizeLimitFilter extends OncePerRequestFilter {

	private final ProblemWriter problems;

	@Override
	protected boolean shouldNotFilter(HttpServletRequest request) {
		return !BugReportController.PATH.equals(request.getRequestURI());
	}

	@Override
	protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
			throws ServletException, IOException {
		HttpServletRequest checked = BodySizeLimit.enforce(request, response, BugReportLimits.BODY_MAX_BYTES, problems,
				"Report exceeds 3 MB");
		if (checked != null) {
			chain.doFilter(checked, response);
		}
	}

}
