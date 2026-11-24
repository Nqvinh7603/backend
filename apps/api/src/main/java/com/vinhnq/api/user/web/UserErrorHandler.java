package com.vinhnq.api.user.web;

import com.vinhnq.api.shared.error.Problems;
import com.vinhnq.api.user.domain.UserNotFoundException;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

/** A session whose user row is gone is treated like no session. */
@RestControllerAdvice
@Order(0)
class UserErrorHandler {

	@ExceptionHandler(UserNotFoundException.class)
	ProblemDetail userNotFound() {
		return Problems.of(HttpStatus.UNAUTHORIZED, "unauthenticated", "Sign in required");
	}

}
