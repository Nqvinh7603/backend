package com.vinhnq.runner;

import java.util.List;
import java.util.UUID;

/**
 * What a runner gets from the queue: source, stdin of every test, limits. Never an expected output.
 * {@code kind}: {@code JAVA} (exercises, incident labs: the Java sandbox) or {@code AWS_CLI} / {@code AWS_TF} (AWS labs:
 * the source is the learner's shell script or Terraform file, the inputs are the API's read-only probe commands and
 * {@code timeMs} is the learner's wall-clock limit).
 */
public record Job(UUID id, String kind, String source, List<String> inputs, int timeMs, int memoryMb, int outputBytes) {

	public static final String JAVA = "JAVA";

	public static final String AWS_CLI = "AWS_CLI";

	public static final String AWS_TF = "AWS_TF";

	public Job {
		inputs = List.copyOf(inputs);
	}

	/** A Java job. */
	public Job(UUID id, String source, List<String> inputs, int timeMs, int memoryMb, int outputBytes) {
		this(id, JAVA, source, inputs, timeMs, memoryMb, outputBytes);
	}

}
