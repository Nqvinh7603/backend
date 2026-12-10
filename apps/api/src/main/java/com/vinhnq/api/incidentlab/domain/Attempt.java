package com.vinhnq.api.incidentlab.domain;

import java.time.Duration;
import java.time.Instant;
import java.util.UUID;

/** A member's try at a lab (table incident_lab_attempt). */
public record Attempt(UUID id, long userId, String slug, Status status, Instant startedAt, int hintsUsed,
		String rootCause, Boolean rootCauseCorrect, Instant fixedAt, int verifyRuns, Integer score, Instant finishedAt) {

	public enum Status {

		ACTIVE, RESOLVED, ABANDONED

	}

	public boolean active() {
		return status == Status.ACTIVE;
	}

	public boolean answered() {
		return rootCause != null;
	}

	public boolean fixed() {
		return fixedAt != null;
	}

	/** Score breakdown of a finished attempt (recomputed from the stored facts; abandoned = 0). */
	public Scoring.Score breakdown(int targetMinutes) {
		if (status != Status.RESOLVED) {
			return Scoring.Score.ZERO;
		}
		return Scoring.of(Boolean.TRUE.equals(rootCauseCorrect), fixed(), Duration.between(startedAt, fixedAt),
				targetMinutes, hintsUsed);
	}

}
