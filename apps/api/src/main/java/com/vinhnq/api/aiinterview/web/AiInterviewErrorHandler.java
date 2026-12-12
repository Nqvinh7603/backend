package com.vinhnq.api.aiinterview.web;

import com.vinhnq.api.aiinterview.domain.AiInterviewException;
import com.vinhnq.api.shared.error.Problems;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@RestControllerAdvice
@Order(0)
class AiInterviewErrorHandler {

	@ExceptionHandler(AiInterviewException.class)
	ProblemDetail ai(AiInterviewException ex) {
		return Problems.of(HttpStatus.valueOf(ex.status()), ex.code(), ex.getMessage());
	}

}
