package com.vinhnq.api.pro.web;

import com.vinhnq.api.pro.domain.ProException;
import com.vinhnq.api.shared.error.Problems;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@RestControllerAdvice
@Order(0)
class ProErrorHandler {

	@ExceptionHandler(ProException.class)
	ProblemDetail pro(ProException ex) {
		return Problems.of(HttpStatus.valueOf(ex.status()), ex.code(), ex.getMessage());
	}

}
