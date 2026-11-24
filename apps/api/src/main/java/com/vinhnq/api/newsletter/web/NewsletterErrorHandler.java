package com.vinhnq.api.newsletter.web;

import com.vinhnq.api.newsletter.domain.NewsletterException;
import com.vinhnq.api.shared.error.Problems;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

/** ProblemDetail with the stable {@code error} code ({@code already_sent}, {@code no_subscribers}, {@code invalid_token}). */
@RestControllerAdvice
@Order(0)
class NewsletterErrorHandler {

	@ExceptionHandler(NewsletterException.class)
	ProblemDetail newsletter(NewsletterException ex) {
		return Problems.of(HttpStatus.valueOf(ex.status()), ex.error(), ex.getMessage());
	}

}
