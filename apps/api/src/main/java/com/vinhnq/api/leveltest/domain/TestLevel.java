package com.vinhnq.api.leveltest.domain;

import java.util.Arrays;
import java.util.Optional;

/** The verdict of a level test (see {@link LevelTestRules#levelOf}). */
public enum TestLevel {

	JUNIOR("junior"), MIDDLE("middle"), SENIOR("senior");

	private final String key;

	TestLevel(String key) {
		this.key = key;
	}

	public String key() {
		return key;
	}

	public static Optional<TestLevel> fromKey(String key) {
		return Arrays.stream(values()).filter(l -> l.key.equals(key)).findFirst();
	}

}
