package com.vinhnq.api.turnstile.domain;

/** 503: siteverify could not give an answer (timeout, network, 5xx, our own secret rejected). Fails closed. */
public class TurnstileUnavailableException extends RuntimeException {

	public TurnstileUnavailableException(String message, Throwable cause) {
		super(message, cause);
	}

}
