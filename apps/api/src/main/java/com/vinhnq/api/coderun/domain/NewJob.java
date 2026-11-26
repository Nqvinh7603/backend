package com.vinhnq.api.coderun.domain;

import java.util.List;
import java.util.UUID;

/** What goes into the queue: inputs and limits only. Expected outputs never leave the API. */
public record NewJob(UUID id, long userId, String exercise, RunMode mode, String source, List<String> inputs,
		int timeMs, int memoryMb, int outputBytes) {

	public NewJob {
		inputs = List.copyOf(inputs);
	}

}
