package com.pay.infra.acquirer;

/**
 * Spring's ResourceAccessException wrapping java.net.SocketTimeoutException: no response within the read timeout.
 * The outcome on the acquirer's side is unknown.
 */
public class AcquirerTimeoutException extends RuntimeException {

	public AcquirerTimeoutException(String message) {
		super(message);
	}

}
