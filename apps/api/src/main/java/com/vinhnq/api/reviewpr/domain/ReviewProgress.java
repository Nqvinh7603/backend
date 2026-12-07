package com.vinhnq.api.reviewpr.domain;

import java.time.Instant;

/** A member's progress on one exercise: graded submissions, best score (0-100), last submission. */
public record ReviewProgress(int attempts, int best, Instant lastAt) {

	public static final ReviewProgress NONE = new ReviewProgress(0, 0, null);

}
