package com.vinhnq.api.comment.domain;

import java.time.Duration;

/** The owner-approved community limits, in one place. */
public final class CommentLimits {

	public static final int MAX_LENGTH = 2000;

	public static final int MAX_LINKS = 2;

	public static final int MAX_PER_HOUR = 10;

	public static final Duration MIN_INTERVAL = Duration.ofSeconds(20);

	public static final Duration EDIT_WINDOW = Duration.ofMinutes(15);

	/** Distinct reporters that hide a comment until a moderator reviews it. */
	public static final int HIDE_AT_REPORTS = 3;

	public static final int PAGE_SIZE = 20;

	/** Replies embedded under each top-level comment of a thread page; the rest load on demand. */
	public static final int REPLY_PREVIEW = 3;

	private CommentLimits() {
	}

}
