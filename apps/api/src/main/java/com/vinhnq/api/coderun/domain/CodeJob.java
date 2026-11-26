package com.vinhnq.api.coderun.domain;

import java.time.Instant;
import java.util.UUID;

/** A row of code_job as the API sees it. {@code raw} is set once a runner finished, {@code graded} once graded. */
public record CodeJob(UUID id, long userId, String exercise, RunMode mode, RunStatus status, RawRun raw,
		GradedRun graded, String error, Instant createdAt, Instant finishedAt) {
}
