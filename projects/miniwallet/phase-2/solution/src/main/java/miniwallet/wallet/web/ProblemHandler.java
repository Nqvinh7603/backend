package miniwallet.wallet.web;

import jakarta.validation.ConstraintViolationException;
import miniwallet.wallet.WalletException;
import miniwallet.wallet.reliability.RateLimiter;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.HandlerMethodValidationException;

/** Mọi lỗi trả application/problem+json (RFC 9457) kèm "code" để client rẽ nhánh. */
@RestControllerAdvice
class ProblemHandler {

	@ExceptionHandler(RateLimiter.RateLimitedException.class)
	ResponseEntity<ProblemDetail> rateLimited(RateLimiter.RateLimitedException e) {
		return ResponseEntity.status(e.status()).header(HttpHeaders.RETRY_AFTER, String.valueOf(e.retryAfterSeconds())).body(problem(e.status(), e.code(), e.getMessage()));
	}

	@ExceptionHandler(WalletException.class)
	ProblemDetail wallet(WalletException e) {
		return problem(e.status(), e.code(), e.getMessage());
	}

	@ExceptionHandler({ MethodArgumentNotValidException.class, HandlerMethodValidationException.class, ConstraintViolationException.class, HttpMessageNotReadableException.class })
	ProblemDetail invalid(Exception e) {
		return problem(HttpStatus.BAD_REQUEST, "VALIDATION_FAILED", "request is invalid");
	}

	static ProblemDetail problem(HttpStatus status, String code, String detail) {
		ProblemDetail problem = ProblemDetail.forStatusAndDetail(status, detail);
		problem.setProperty("code", code);
		return problem;
	}
}
