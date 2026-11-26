package com.vinhnq.api.comment.domain;

/** 400 with a stable code ({@code too_many_links}, {@code spam}, {@code empty_comment}, ...). */
public class CommentRejectedException extends RuntimeException {

	private final String code;

	public CommentRejectedException(String code, String message) {
		super(message);
		this.code = code;
	}

	public String code() {
		return code;
	}

}
