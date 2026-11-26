package com.vinhnq.api.comment.domain;

/** 403 {@code comment_banned}: a moderator stopped this user from commenting. */
public class CommentBannedException extends RuntimeException {

	public CommentBannedException() {
		super("You can no longer comment on this site");
	}

}
