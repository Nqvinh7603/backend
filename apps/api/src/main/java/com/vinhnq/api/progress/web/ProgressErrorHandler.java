package com.vinhnq.api.progress.web;

import com.vinhnq.api.progress.domain.InvalidProgressException;
import com.vinhnq.api.progress.domain.ProgressTooLargeException;
import com.vinhnq.api.shared.error.Problems;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@RestControllerAdvice
@Order(0)
class ProgressErrorHandler {

	@ExceptionHandler(InvalidProgressException.class)
	ProblemDetail invalid(InvalidProgressException ex) {
		return Problems.of(HttpStatus.BAD_REQUEST, "invalid_progress", ex.getMessage());
	}

	@ExceptionHandler(ProgressTooLargeException.class)
	ProblemDetail tooLarge(ProgressTooLargeException ex) {
		return Problems.of(HttpStatus.CONTENT_TOO_LARGE, "payload_too_large", ex.getMessage());
	}

}
