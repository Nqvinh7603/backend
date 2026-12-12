package com.vinhnq.api.bugreport.web;

import com.vinhnq.api.bugreport.domain.BugReportLimits;
import com.vinhnq.api.bugreport.domain.BugReportRateLimitedException;
import com.vinhnq.api.shared.error.Problems;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@RestControllerAdvice
@Order(0)
class BugReportErrorHandler {

	@ExceptionHandler(BugReportRateLimitedException.class)
	ResponseEntity<ProblemDetail> rateLimited(BugReportRateLimitedException ex) {
		return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
			.header(HttpHeaders.RETRY_AFTER, String.valueOf(BugReportLimits.WINDOW.toSeconds()))
			.body(Problems.of(HttpStatus.TOO_MANY_REQUESTS, "rate_limited", ex.getMessage()));
	}

}
