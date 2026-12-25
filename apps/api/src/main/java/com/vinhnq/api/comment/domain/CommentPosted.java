package com.vinhnq.api.comment.domain;

import java.util.List;

/**
 * Raised in the transaction that stores a new comment. {@code path}: its page and anchor, without the language.
 * {@code others}: whoever else has a visible comment in the same exchange (empty for a top-level comment).
 */
public record CommentPosted(long commentId, String path, long authorId, String authorName, String excerpt,
		List<Long> others) {

	private static final int EXCERPT = 200;

	public CommentPosted {
		others = List.copyOf(others);
	}

	public static CommentPosted of(Comment comment, List<Long> others) {
		CommentTarget target = comment.target();
		String page = switch (target.type()) {
			case POST -> "/posts/" + target.key();
			// The web app sends this to the question's page in its current topic.
			case QUESTION -> "/interview/kb/" + target.key().substring("kb-".length());
		};
		String line = comment.body().replaceAll("\\s+", " ").strip();
		return new CommentPosted(comment.id(), page + "/#comment-" + comment.id(), comment.author().id(),
				Author.firstName(comment.author().name()),
				line.length() > EXCERPT ? line.substring(0, EXCERPT - 1) + "…" : line,
				others.stream().filter(id -> id != comment.author().id()).toList());
	}

}
