package com.vinhnq.api.comment.domain;

/** Who reads a thread: null id for a guest. */
public record Viewer(Long userId, boolean banned) {

	public static final Viewer GUEST = new Viewer(null, false);

	public boolean isSignedIn() {
		return userId != null;
	}

	public boolean isAuthor(Comment comment) {
		return userId != null && comment.author().id() == userId;
	}

}
