package com.vinhnq.api.shared.error;

import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;

/**
 * RFC 9457 bodies used everywhere. Besides the standard members, {@code error} carries a stable machine-readable
 * code (unauthenticated, forbidden, conflict, invalid_credentials, ...) that clients can branch on.
 */
public final class Problems {

	public static final String CODE = "error";

	private Problems() {
	}

	public static ProblemDetail of(HttpStatus status, String code, String detail) {
		ProblemDetail problem = ProblemDetail.forStatusAndDetail(status, detail);
		problem.setProperty(CODE, code);
		return problem;
	}

}
