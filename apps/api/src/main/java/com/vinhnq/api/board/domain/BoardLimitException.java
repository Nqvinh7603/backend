package com.vinhnq.api.board.domain;

/** 409 {@code limit_reached}: a cap of {@link BoardLimits} would be exceeded. */
public class BoardLimitException extends RuntimeException {

	public BoardLimitException(String message) {
		super(message);
	}

}
