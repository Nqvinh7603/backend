package com.vinhnq.api.user.web;

import com.vinhnq.api.user.domain.UserNotFoundException;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestControllerAdvice;

/** A session whose user row is gone is treated like no session. */
@RestControllerAdvice
class UserErrorHandler {

	@ExceptionHandler(UserNotFoundException.class)
	@ResponseStatus(HttpStatus.UNAUTHORIZED)
	Map<String, String> userNotFound() {
		return Map.of("error", "unauthenticated");
	}

}
