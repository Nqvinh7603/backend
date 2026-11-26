package com.vinhnq.api.comment.web;

import com.vinhnq.api.comment.domain.CommentBannedException;
import com.vinhnq.api.comment.domain.CommentRateLimitedException;
import com.vinhnq.api.comment.domain.CommentRejectedException;
import com.vinhnq.api.comment.domain.SignInRequiredException;
import com.vinhnq.api.shared.error.Problems;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@RestControllerAdvice
@Order(0)
class CommentErrorHandler {

	@ExceptionHandler(CommentRejectedException.class)
	ProblemDetail rejected(CommentRejectedException ex) {
		HttpStatus status = "edit_window_closed".equals(ex.code()) ? HttpStatus.CONFLICT : HttpStatus.BAD_REQUEST;
		return Problems.of(status, ex.code(), ex.getMessage());
	}

	@ExceptionHandler(CommentRateLimitedException.class)
	ProblemDetail rateLimited(CommentRateLimitedException ex, HttpServletResponse response) {
		response.setHeader(HttpHeaders.RETRY_AFTER, String.valueOf(Math.max(1, ex.retryAfter().toSeconds() + 1)));
		return Problems.of(HttpStatus.TOO_MANY_REQUESTS, "rate_limited", ex.getMessage());
	}

	@ExceptionHandler(CommentBannedException.class)
	ProblemDetail banned(CommentBannedException ex) {
		return Problems.of(HttpStatus.FORBIDDEN, "comment_banned", ex.getMessage());
	}

	@ExceptionHandler(SignInRequiredException.class)
	ProblemDetail signIn(SignInRequiredException ex) {
		return Problems.of(HttpStatus.UNAUTHORIZED, "unauthenticated", ex.getMessage());
	}

}
