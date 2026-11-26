package com.vinhnq.runner;

import java.util.List;
import java.util.UUID;

/** What a runner gets from the queue: source, stdin of every test, limits. Never an expected output. */
public record Job(UUID id, String source, List<String> inputs, int timeMs, int memoryMb, int outputBytes) {

	public Job {
		inputs = List.copyOf(inputs);
	}

}
