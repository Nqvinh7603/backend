package com.vinhnq.api.profile.web;

import com.vinhnq.api.profile.domain.ProfileException;
import com.vinhnq.api.shared.error.Problems;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@RestControllerAdvice
@Order(0)
class ProfileErrorHandler {

	@ExceptionHandler(ProfileException.class)
	ProblemDetail profile(ProfileException ex) {
		HttpStatus status = "username_taken".equals(ex.code()) ? HttpStatus.CONFLICT : HttpStatus.BAD_REQUEST;
		return Problems.of(status, ex.code(), ex.getMessage());
	}

}
