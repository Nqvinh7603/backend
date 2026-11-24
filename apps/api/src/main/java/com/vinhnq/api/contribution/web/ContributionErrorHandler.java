package com.vinhnq.api.contribution.web;

import com.vinhnq.api.contribution.domain.RateLimitExceededException;
import com.vinhnq.api.shared.error.Problems;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@RestControllerAdvice
@Order(0)
class ContributionErrorHandler {

	@ExceptionHandler(RateLimitExceededException.class)
	ProblemDetail rateLimited(RateLimitExceededException ex) {
		return Problems.of(HttpStatus.TOO_MANY_REQUESTS, "rate_limited", ex.getMessage());
	}

}
