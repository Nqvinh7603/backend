package com.vinhnq.api.challenge.domain;

import java.util.Locale;

/** A daily challenge is one free quiz question or one short free "fix the AI's code" exercise. */
public enum ChallengeKind {

	QUIZ, CODE;

	public String key() {
		return name().toLowerCase(Locale.ROOT);
	}

	public static ChallengeKind fromKey(String key) {
		return valueOf(key.toUpperCase(Locale.ROOT));
	}

}
