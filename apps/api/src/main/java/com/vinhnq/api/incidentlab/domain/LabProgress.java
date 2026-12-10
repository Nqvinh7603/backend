package com.vinhnq.api.incidentlab.domain;

import java.time.Instant;

/** A member's progress on one lab: tries, best score of a resolved try, whether one is in progress. */
public record LabProgress(int attempts, Integer best, boolean active, Instant lastAt) {

	public static final LabProgress NONE = new LabProgress(0, null, false, null);

}
