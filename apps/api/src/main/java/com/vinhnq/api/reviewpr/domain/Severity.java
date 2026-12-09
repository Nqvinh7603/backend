package com.vinhnq.api.reviewpr.domain;

import java.util.Locale;
import java.util.Optional;

/**
 * How bad a planted issue is, and how much it weighs in the score. HIGH blocks the merge (data loss, exploitable,
 * outage under normal load): approving a PR that has one costs {@link ReviewGrader#APPROVE_BLOCKER_PENALTY} points.
 */
public enum Severity {

	HIGH(3), MEDIUM(2), LOW(1);

	private final int weight;

	Severity(int weight) {
		this.weight = weight;
	}

	public int weight() {
		return weight;
	}

	public static Optional<Severity> fromKey(String key) {
		if (key == null) {
			return Optional.empty();
		}
		try {
			return Optional.of(valueOf(key.strip().toUpperCase(Locale.ROOT)));
		}
		catch (IllegalArgumentException e) {
			return Optional.empty();
		}
	}

}
