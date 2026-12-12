package com.vinhnq.api.duel.web;

import com.vinhnq.api.duel.domain.DuelException;
import com.vinhnq.api.shared.error.Problems;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@RestControllerAdvice
@Order(0)
class DuelErrorHandler {

	/** The duel's own code ({@code room_full}, {@code duel_unavailable}…) so the web shows the right message. */
	@ExceptionHandler(DuelException.class)
	ProblemDetail duel(DuelException ex) {
		return Problems.of(HttpStatus.valueOf(ex.status()), ex.code(), ex.getMessage());
	}

}
