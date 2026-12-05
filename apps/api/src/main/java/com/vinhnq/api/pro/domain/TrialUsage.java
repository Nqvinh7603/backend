package com.vinhnq.api.pro.domain;

import java.time.Instant;

/** Today's trial uses of a member per kind (distinct items), the limits and the next Vietnam midnight. */
public record TrialUsage(Count answers, Count code, Count mocks, Count posts, Instant resetAt) {

	public record Count(int used, int limit) {

		public int remaining() {
			return Math.max(0, limit - used);
		}

	}

}
