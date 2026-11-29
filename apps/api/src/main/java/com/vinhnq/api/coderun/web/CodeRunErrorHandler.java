package com.vinhnq.api.coderun.web;

import com.vinhnq.api.coderun.domain.CodeRunException;
import com.vinhnq.api.shared.error.Problems;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@RestControllerAdvice
@Order(0)
class CodeRunErrorHandler {

	@ExceptionHandler(CodeRunException.RateLimited.class)
	ResponseEntity<ProblemDetail> rateLimited(CodeRunException.RateLimited ex) {
		ProblemDetail problem = Problems.of(HttpStatus.TOO_MANY_REQUESTS, "rate_limited", ex.getMessage());
		problem.setProperty("reason", ex.reason());
		problem.setProperty("retryAfter", ex.retryAfterSeconds());
		return respond(HttpStatus.TOO_MANY_REQUESTS, problem, ex.retryAfterSeconds());
	}

	@ExceptionHandler(CodeRunException.RunnerUnavailable.class)
	ResponseEntity<ProblemDetail> unavailable(CodeRunException.RunnerUnavailable ex) {
		ProblemDetail problem = Problems.of(HttpStatus.SERVICE_UNAVAILABLE, "runner_unavailable", ex.getMessage());
		problem.setProperty("retryAfter", ex.retryAfterSeconds());
		return respond(HttpStatus.SERVICE_UNAVAILABLE, problem, ex.retryAfterSeconds());
	}

	@ExceptionHandler(CodeRunException.SolutionLocked.class)
	ResponseEntity<ProblemDetail> solutionLocked(CodeRunException.SolutionLocked ex) {
		ProblemDetail problem = Problems.of(HttpStatus.FORBIDDEN, "solution_locked", ex.getMessage());
		problem.setProperty("failedSubmitsNeeded", ex.failedSubmitsNeeded());
		return ResponseEntity.status(HttpStatus.FORBIDDEN).contentType(MediaType.APPLICATION_PROBLEM_JSON).body(problem);
	}

	private static ResponseEntity<ProblemDetail> respond(HttpStatus status, ProblemDetail problem, long retryAfter) {
		return ResponseEntity.status(status)
			.header(HttpHeaders.RETRY_AFTER, String.valueOf(retryAfter))
			.contentType(MediaType.APPLICATION_PROBLEM_JSON)
			.body(problem);
	}

}
