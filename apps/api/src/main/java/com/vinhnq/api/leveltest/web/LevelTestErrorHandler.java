package com.vinhnq.api.leveltest.web;

import com.vinhnq.api.leveltest.domain.LevelTestLimitException;
import com.vinhnq.api.shared.error.Problems;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@RestControllerAdvice
@Order(0)
class LevelTestErrorHandler {

	/** 429 {@code level_test_limit} with {@code nextStartAt}: the tier's next allowed start. */
	@ExceptionHandler(LevelTestLimitException.class)
	ProblemDetail limited(LevelTestLimitException ex) {
		ProblemDetail problem = Problems.of(HttpStatus.TOO_MANY_REQUESTS, "level_test_limit", ex.getMessage());
		problem.setProperty("nextStartAt", ex.nextStartAt().toString());
		return problem;
	}

}
