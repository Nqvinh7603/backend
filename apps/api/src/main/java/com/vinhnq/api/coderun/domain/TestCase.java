package com.vinhnq.api.coderun.domain;

import java.util.Map;

/**
 * One stdin/stdout test. Hidden tests stay in the API: only {@code input} is ever handed to a runner. {@code note}
 * (vi, en) says what a hidden test tries; a member reads it once that test failed. Examples have none: their data is
 * on the page.
 */
public record TestCase(String input, String expected, boolean hidden, Map<String, String> note) {

	public TestCase {
		note = Map.copyOf(note);
	}

	public TestCase(String input, String expected, boolean hidden) {
		this(input, expected, hidden, Map.of());
	}

}
