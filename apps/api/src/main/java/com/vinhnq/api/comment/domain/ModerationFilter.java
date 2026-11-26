package com.vinhnq.api.comment.domain;

public enum ModerationFilter {

	/** Any comment with at least one report that is not deleted (hidden ones included). */
	REPORTED,
	/** Hidden by the report threshold, waiting for a decision. */
	HIDDEN

}
