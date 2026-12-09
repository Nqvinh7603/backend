package com.pay.infra.acquirer;

/** Spring's HttpServerErrorException: the acquirer answered 5xx (its docs guarantee a 5xx moved no money). */
public class AcquirerServerException extends RuntimeException {

	private final int status;

	public AcquirerServerException(int status, String message) {
		super(status + " " + message);
		this.status = status;
	}

	public int status() {
		return status;
	}

}
