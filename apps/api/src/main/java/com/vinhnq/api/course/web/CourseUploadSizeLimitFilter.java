package com.vinhnq.api.course.web;

import com.vinhnq.api.course.application.CourseImport;
import com.vinhnq.api.shared.error.ProblemWriter;
import com.vinhnq.api.shared.web.BodySizeLimit;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.Set;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/** Chapters and zips are bigger than the 64 KB default body: both upload paths get the 5 MB cap of a zip. */
@Component
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class CourseUploadSizeLimitFilter extends OncePerRequestFilter {

	private static final Set<String> PATHS = Set.of(AdminCourseController.CHAPTERS, AdminCourseController.FILES);

	private final ProblemWriter problems;

	@Override
	protected boolean shouldNotFilter(HttpServletRequest request) {
		return !PATHS.contains(request.getRequestURI());
	}

	@Override
	protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
			throws ServletException, IOException {
		HttpServletRequest checked = BodySizeLimit.enforce(request, response, CourseImport.FILE_MAX_BYTES, problems,
				"Upload exceeds 5 MB");
		if (checked != null) {
			chain.doFilter(checked, response);
		}
	}

}
