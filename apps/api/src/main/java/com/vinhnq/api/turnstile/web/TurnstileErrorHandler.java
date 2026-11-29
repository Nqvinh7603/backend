package com.vinhnq.api.turnstile.web;

import com.vinhnq.api.shared.error.Problems;
import com.vinhnq.api.turnstile.domain.TurnstileRejectedException;
import com.vinhnq.api.turnstile.domain.TurnstileUnavailableException;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@RestControllerAdvice
@Order(0)
class TurnstileErrorHandler {

	@ExceptionHandler(TurnstileRejectedException.class)
	ProblemDetail rejected(TurnstileRejectedException ex) {
		return Problems.of(HttpStatus.BAD_REQUEST, ex.code(), ex.getMessage());
	}

	@ExceptionHandler(TurnstileUnavailableException.class)
	ProblemDetail unavailable(TurnstileUnavailableException ex, HttpServletResponse response) {
		response.setHeader(HttpHeaders.RETRY_AFTER, "10");
		return Problems.of(HttpStatus.SERVICE_UNAVAILABLE, "turnstile_unavailable",
				"Chưa kiểm tra chống bot được lúc này; hãy thử lại sau ít giây hoặc đăng nhập bằng Google");
	}

}
