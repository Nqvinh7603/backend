package com.vinhnq.api.progress.domain;

public class ProgressTooLargeException extends RuntimeException {

	public ProgressTooLargeException(int maxBytes) {
		super("Progress payload exceeds " + maxBytes + " bytes");
	}

}
