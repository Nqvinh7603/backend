package com.vinhnq.api.dossier.web;

import com.vinhnq.api.dossier.domain.DossierLimitException;
import com.vinhnq.api.dossier.domain.DossierReadOnlyException;
import com.vinhnq.api.dossier.domain.DossierTooLargeException;
import com.vinhnq.api.dossier.domain.InvalidDossierException;
import com.vinhnq.api.shared.error.Problems;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@RestControllerAdvice
@Order(0)
class DossierErrorHandler {

	@ExceptionHandler(InvalidDossierException.class)
	ProblemDetail invalid(InvalidDossierException ex) {
		return Problems.of(HttpStatus.BAD_REQUEST, "invalid_dossier", ex.getMessage());
	}

	@ExceptionHandler(DossierTooLargeException.class)
	ProblemDetail tooLarge(DossierTooLargeException ex) {
		return Problems.of(HttpStatus.CONTENT_TOO_LARGE, "payload_too_large", ex.getMessage());
	}

	@ExceptionHandler(DossierLimitException.class)
	ProblemDetail limit(DossierLimitException ex) {
		return Problems.of(HttpStatus.FORBIDDEN, "dossier_limit", ex.getMessage());
	}

	@ExceptionHandler(DossierReadOnlyException.class)
	ProblemDetail readOnly(DossierReadOnlyException ex) {
		return Problems.of(HttpStatus.FORBIDDEN, "dossier_readonly", ex.getMessage());
	}

}
