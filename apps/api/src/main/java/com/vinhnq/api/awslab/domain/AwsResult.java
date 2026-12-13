package com.vinhnq.api.awslab.domain;

import java.util.List;

/**
 * A graded AWS lab run (stored in aws_lab_run.checks).
 *
 * @param passed every check passed
 * @param scriptExit exit code of the learner's script (Terraform: of init / plan / apply)
 * @param output the learner's script output (stdout + stderr, capped by the sandbox)
 * @param bootMs emulator start in the sandbox
 * @param scriptMs the learner's script wall-clock time
 */
public record AwsResult(boolean passed, List<CheckOutcome> checks, int scriptExit, boolean timedOut,
		boolean outputExceeded, String output, long bootMs, long scriptMs) {

	public AwsResult {
		checks = checks == null ? List.of() : List.copyOf(checks);
	}

	/**
	 * @param found what the probe saw at the check's path (short, for "expected X, found Y"); null when nothing
	 */
	public record CheckOutcome(String id, boolean passed, String found) {
	}

}
