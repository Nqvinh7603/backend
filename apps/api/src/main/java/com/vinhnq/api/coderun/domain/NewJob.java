package com.vinhnq.api.coderun.domain;

import java.util.List;
import java.util.UUID;

/**
 * What goes into the queue: inputs and limits only. Expected outputs never leave the API. {@code kind} picks the
 * sandbox pool that may claim it: {@code JAVA} (default), {@code AWS_CLI} or {@code AWS_TF} (AWS labs).
 */
public record NewJob(UUID id, long userId, String exercise, RunMode mode, String source, List<String> inputs,
		int timeMs, int memoryMb, int outputBytes, String kind) {

	public static final String JAVA = "JAVA";

	public NewJob {
		inputs = List.copyOf(inputs);
		kind = kind == null ? JAVA : kind;
	}

	public NewJob(UUID id, long userId, String exercise, RunMode mode, String source, List<String> inputs, int timeMs,
			int memoryMb, int outputBytes) {
		this(id, userId, exercise, mode, source, inputs, timeMs, memoryMb, outputBytes, JAVA);
	}

}
