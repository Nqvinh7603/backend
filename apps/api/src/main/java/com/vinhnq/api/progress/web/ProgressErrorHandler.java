package com.vinhnq.api.progress.web;

import com.vinhnq.api.progress.domain.InvalidProgressException;
import com.vinhnq.api.progress.domain.ProgressTooLargeException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@RestControllerAdvice
class ProgressErrorHandler {

	@ExceptionHandler(InvalidProgressException.class)
	ProblemDetail invalid(InvalidProgressException ex) {
		return ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST, ex.getMessage());
	}

	@ExceptionHandler(ProgressTooLargeException.class)
	ProblemDetail tooLarge(ProgressTooLargeException ex) {
		return ProblemDetail.forStatusAndDetail(HttpStatus.CONTENT_TOO_LARGE, ex.getMessage());
	}

}
