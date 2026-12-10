package com.vinhnq.api.access.domain;

import java.time.Instant;

/**
 * A flag as the admin screen shows it. {@code audience}: who sees it now. {@code stored}: the table's value, which
 * differs when {@code pinnedByEnv} (the old env switch is on, and it wins).
 */
public record FeatureFlag(Flag flag, Audience audience, Audience stored, boolean pinnedByEnv, String note,
		String updatedByEmail, Instant updatedAt) {
}
