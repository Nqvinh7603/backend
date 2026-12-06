package com.vinhnq.api.comment.domain;

public enum ModerationFilter {

	/** Any comment with at least one report that is not deleted (hidden ones included). */
	REPORTED,
	/** Hidden by the report threshold, waiting for a decision. */
	HIDDEN,
	/** Every comment that is not deleted; reported ones are pinned on top (the admin "Nội dung" table). */
	ALL

}
