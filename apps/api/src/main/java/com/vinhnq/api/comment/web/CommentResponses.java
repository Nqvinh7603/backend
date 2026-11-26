package com.vinhnq.api.comment.web;

import com.vinhnq.api.comment.domain.Author;
import com.vinhnq.api.comment.domain.Comment;
import com.vinhnq.api.comment.domain.CommentStatus;
import com.vinhnq.api.comment.domain.Viewer;
import java.time.Instant;
import java.util.Set;

/** Wire shapes. Placeholders (deleted, or hidden and not yours) carry no body and no author. */
final class CommentResponses {

	private CommentResponses() {
	}

	record AuthorBody(long id, String name, String avatarUrl, String username) {

		static AuthorBody from(Author a) {
			return new AuthorBody(a.id(), a.name(), a.avatarUrl(), a.username());
		}

	}

	record CommentBody(long id, Long parentId, AuthorBody author, String body, CommentStatus status,
			Instant createdAt, Instant editedAt, boolean mine, boolean canEdit, boolean reported) {

		static CommentBody of(Comment c, Viewer viewer, Set<Long> reportedByViewer, Instant now) {
			boolean mine = viewer.isAuthor(c);
			boolean placeholder = c.status() == CommentStatus.DELETED || (c.status() == CommentStatus.HIDDEN && !mine);
			return new CommentBody(c.id(), c.parentId(), placeholder ? null : AuthorBody.from(c.author()),
					placeholder ? null : c.body(), c.status(), c.createdAt(), placeholder ? null : c.editedAt(), mine,
					mine && !viewer.banned() && c.isEditableAt(now), reportedByViewer.contains(c.id()));
		}

	}

}
