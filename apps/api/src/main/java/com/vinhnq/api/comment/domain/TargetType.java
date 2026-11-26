package com.vinhnq.api.comment.domain;

/** What a thread hangs off: a post (public) or an interview question (members only). */
public enum TargetType {

	POST, QUESTION;

	/** Question pages are behind sign-in, so their threads are too. */
	public boolean requiresSignIn() {
		return this == QUESTION;
	}

}
