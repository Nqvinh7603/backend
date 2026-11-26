package com.vinhnq.api.profile.domain;

import java.time.Instant;

/** A cached stats row and the progress version it was computed from. */
public record StoredStats(ProfileStats stats, long progressVersion, Instant computedAt) {
}
