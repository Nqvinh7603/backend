package com.pay.infra.acquirer;

/**
 * Spring's HttpClientErrorException: the acquirer answered 4xx. Final, retrying cannot change it. {@code code} is
 * the acquirer's error code, e.g. 402 {@code card_declined}, 402 {@code insufficient_funds}, 422
 * {@code idempotency_key_in_use}.
 */
public class AcquirerClientException extends RuntimeException {

	private final int status;

	private final String code;

	public AcquirerClientException(int status, String code) {
		super(status + " " + code);
		this.status = status;
		this.code = code;
	}

	public int status() {
		return status;
	}

	public String code() {
		return code;
	}

}
