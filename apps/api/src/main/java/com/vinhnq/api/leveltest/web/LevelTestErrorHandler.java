package com.vinhnq.api.leveltest.web;

import com.vinhnq.api.leveltest.domain.LevelTestRateLimitedException;
import com.vinhnq.api.shared.error.Problems;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@RestControllerAdvice
@Order(0)
class LevelTestErrorHandler {

	@ExceptionHandler(LevelTestRateLimitedException.class)
	ProblemDetail rateLimited(LevelTestRateLimitedException ex) {
		return Problems.of(HttpStatus.TOO_MANY_REQUESTS, "rate_limited", ex.getMessage());
	}

}
