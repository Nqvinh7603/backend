package com.vinhnq.api.pro.domain;

/**
 * Max-only features, checked per item by {@code Entitlements}. Free and Pro members get a few trial items of the first
 * two (see {@link #trials}); full projects have no trial.
 */
public enum Feature {

	/** "Review an AI-written PR" exercises (item = exercise slug). */
	REVIEW_PR,
	/** Incident labs (item = lab slug). */
	INCIDENT_LAB,
	/** Full real-world projects (item = project slug). */
	PROJECT_FULL;

	/** Trial items a member without Max may start (counted once per item, for good): Free 1, Pro 3; projects 0. */
	public int trials(boolean pro) {
		if (this == PROJECT_FULL) {
			return 0;
		}
		return pro ? 3 : 1;
	}

}
