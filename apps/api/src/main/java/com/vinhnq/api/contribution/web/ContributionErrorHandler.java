package com.vinhnq.api.contribution.web;

import com.vinhnq.api.contribution.domain.RateLimitExceededException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@RestControllerAdvice
class ContributionErrorHandler {

	@ExceptionHandler(RateLimitExceededException.class)
	ProblemDetail rateLimited(RateLimitExceededException ex) {
		return ProblemDetail.forStatusAndDetail(HttpStatus.TOO_MANY_REQUESTS, ex.getMessage());
	}

}
