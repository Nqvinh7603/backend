package com.vinhnq.api.coderun.domain;

/** One stdin/stdout test. Hidden tests stay in the API: only {@code input} is ever handed to a runner. */
public record TestCase(String input, String expected, boolean hidden) {
}
