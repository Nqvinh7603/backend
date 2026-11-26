package com.vinhnq.api.coderun.domain;

import java.util.List;

/** What a runner reported for a job (table code_job.result): facts, no judgement. */
public record RawRun(Compile compile, List<Test> tests) {

	public RawRun {
		tests = tests == null ? List.of() : List.copyOf(tests);
	}

	public record Compile(boolean ok, long timeMs, boolean timedOut, String output) {
	}

	public record Test(int exit, long timeMs, long memoryKb, boolean timedOut, boolean outputExceeded, String stdout,
			String stderr) {
	}

}
