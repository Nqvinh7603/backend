package com.vinhnq.api.comment.domain;

import java.time.Instant;

/** A stored comment with its author. {@code body} is null unless the status is VISIBLE or HIDDEN. */
public record Comment(long id, CommentTarget target, Long parentId, Author author, String body, CommentStatus status,
		int reportCount, Instant createdAt, Instant editedAt) {

	public boolean isReply() {
		return parentId != null;
	}

	public boolean isEditableAt(Instant now) {
		return status == CommentStatus.VISIBLE && createdAt.plus(CommentLimits.EDIT_WINDOW).isAfter(now);
	}

}
