package com.vinhnq.api.comment.domain;

public enum CommentStatus {

	/** Shown to everyone who can read the thread. */
	VISIBLE,
	/** Reached the report threshold; only its author (and moderators) see it until a moderator decides. */
	HIDDEN,
	/** Removed by its author or a moderator; the body is gone, a placeholder keeps the replies in place. */
	DELETED

}
