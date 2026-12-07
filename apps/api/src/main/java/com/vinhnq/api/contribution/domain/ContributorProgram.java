package com.vinhnq.api.contribution.domain;

/** Rules of the contributor program (phase 1, approved 12/2026). */
public final class ContributorProgram {

	/** Version of the contributor terms the member accepts; bump it when the terms text on /terms changes. */
	public static final String TERMS_VERSION = "2026-12-07";

	/** Program submissions one member may have waiting for review at the same time. */
	public static final int MAX_PENDING = 5;

	/** Pro days granted for each accepted item (stacked after the current Pro period). */
	public static final int REWARD_DAYS = 30;

	public static final int MAX_QUESTION_BODY = 8000;

	public static final int MAX_POST_BODY = 20000;

	private ContributorProgram() {
	}

}
