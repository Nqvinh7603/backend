package com.vinhnq.api.board.web;

import com.vinhnq.api.board.domain.BoardLimitException;
import com.vinhnq.api.shared.error.Problems;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@RestControllerAdvice
@Order(0)
class BoardErrorHandler {

	@ExceptionHandler(BoardLimitException.class)
	ProblemDetail limit(BoardLimitException ex) {
		return Problems.of(HttpStatus.CONFLICT, "limit_reached", ex.getMessage());
	}

}
