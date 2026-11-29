package com.vinhnq.api.coderun.domain;

import java.time.Instant;

/**
 * A member's progress on one exercise (table code_progress): graded runs and submissions, failed submissions
 * (compiled but not accepted) and when it was first solved. Survives the 30-day purge of code_job.
 */
public record ExerciseProgress(String exercise, int runs, int submits, int failedSubmits, Instant solvedAt,
		Instant lastAt) {

	public static ExerciseProgress none(String exercise) {
		return new ExerciseProgress(exercise, 0, 0, 0, null, null);
	}

	public boolean solved() {
		return solvedAt != null;
	}

	public boolean attempted() {
		return runs + submits > 0;
	}

}
