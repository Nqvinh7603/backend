package com.vinhnq.api.awslab.domain;

import java.time.Instant;
import java.util.UUID;

/**
 * A row of aws_lab_run: one run of a lab by a member. {@code status} QUEUED (not graded yet), DONE ({@code result} set)
 * or FAILED (the runner failed the job).
 */
public record LabRun(UUID id, long userId, String lab, String script, String status, Boolean passed, AwsResult result,
		Instant createdAt, Instant finishedAt) {

	/** Per lab: runs, whether any passed, the latest run time. */
	public record Progress(String lab, int runs, boolean passed, Instant lastAt) {
	}

	/** Admin: one day (Vietnam time). */
	public record Day(String day, int runs, int passed, int failed, int members, Integer avgRunMs, Integer avgQueueMs) {
	}

	/** Admin: one lab over the window. */
	public record LabStat(String lab, int runs, int passed, int members, Integer avgRunMs) {
	}

}
