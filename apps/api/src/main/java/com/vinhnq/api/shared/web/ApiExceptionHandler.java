package com.vinhnq.api.shared.web;

import com.vinhnq.api.shared.domain.ConflictException;
import com.vinhnq.api.shared.domain.ForbiddenException;
import com.vinhnq.api.shared.domain.GoneException;
import com.vinhnq.api.shared.domain.InvalidInputException;
import com.vinhnq.api.shared.domain.NotFoundException;
import com.vinhnq.api.shared.error.Problems;
import lombok.extern.slf4j.Slf4j;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;

/**
 * Last-resort mapping of every exception to RFC 9457 ProblemDetail: Spring MVC's own exceptions (via
 * {@link ResponseEntityExceptionHandler}), the shared domain exceptions, method-security denials, and a generic 500
 * that never leaks internals. Feature advices run before this one.
 */
@RestControllerAdvice
@Order(Ordered.LOWEST_PRECEDENCE)
@Slf4j
class ApiExceptionHandler extends ResponseEntityExceptionHandler {

	@ExceptionHandler(InvalidInputException.class)
	ProblemDetail invalid(InvalidInputException ex) {
		return Problems.of(HttpStatus.BAD_REQUEST, "invalid_input", ex.getMessage());
	}

	@ExceptionHandler(NotFoundException.class)
	ProblemDetail notFound(NotFoundException ex) {
		return Problems.of(HttpStatus.NOT_FOUND, "not_found", ex.getMessage());
	}

	@ExceptionHandler(ForbiddenException.class)
	ProblemDetail forbidden(ForbiddenException ex) {
		return Problems.of(HttpStatus.FORBIDDEN, "forbidden", ex.getMessage());
	}

	/** {@code @PreAuthorize} denials; same shape as the filter-level 403. */
	@ExceptionHandler(AccessDeniedException.class)
	ProblemDetail accessDenied(AccessDeniedException ex) {
		return Problems.of(HttpStatus.FORBIDDEN, "forbidden", "You do not have permission to do this");
	}

	@ExceptionHandler(ConflictException.class)
	ProblemDetail conflict(ConflictException ex) {
		return Problems.of(HttpStatus.CONFLICT, "conflict", ex.getMessage());
	}

	@ExceptionHandler(GoneException.class)
	ProblemDetail gone(GoneException ex) {
		return Problems.of(HttpStatus.GONE, "gone", ex.getMessage());
	}

	@ExceptionHandler(com.vinhnq.api.shared.domain.TooManyRequestsException.class)
	org.springframework.http.ResponseEntity<ProblemDetail> tooMany(
			com.vinhnq.api.shared.domain.TooManyRequestsException ex) {
		long seconds = Math.max(1, (ex.retryAfter().toMillis() + 999) / 1000);
		return org.springframework.http.ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
			.header(org.springframework.http.HttpHeaders.RETRY_AFTER, String.valueOf(seconds))
			.body(Problems.of(HttpStatus.TOO_MANY_REQUESTS, "rate_limited", ex.getMessage()));
	}

	@ExceptionHandler(Exception.class)
	ProblemDetail unexpected(Exception ex) {
		log.error("Unhandled exception", ex);
		return Problems.of(HttpStatus.INTERNAL_SERVER_ERROR, "internal_error",
				"Something went wrong; quote the X-Request-Id header when reporting it");
	}

}
