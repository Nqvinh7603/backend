package com.vinhnq.api.identity.domain;

/** Result of linking a GitHub account to a member; the web shows it on /me ({@code ?connect=} key). */
public enum LinkOutcome {

	/** Linked now, or it already was linked to this very member. */
	LINKED("linked"),

	/** That GitHub account is linked to another member: refused, nothing changes. */
	TAKEN("taken"),

	/** This member already has another GitHub account: disconnect it first. */
	ALREADY_LINKED("already");

	private final String key;

	LinkOutcome(String key) {
		this.key = key;
	}

	public String key() {
		return key;
	}

}
