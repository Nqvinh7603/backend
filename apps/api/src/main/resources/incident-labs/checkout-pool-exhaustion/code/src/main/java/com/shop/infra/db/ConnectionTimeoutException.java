package com.shop.infra.db;

/** Hikari's SQLTransientConnectionException: no connection became free within connectionTimeout. */
public class ConnectionTimeoutException extends RuntimeException {

	public ConnectionTimeoutException(String message) {
		super(message);
	}

}
