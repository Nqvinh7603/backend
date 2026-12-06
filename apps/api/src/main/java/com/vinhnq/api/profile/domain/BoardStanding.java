package com.vinhnq.api.profile.domain;

/** Where one member stands on one board of the last snapshot. */
public record BoardStanding(LeaderboardPeriod period, LeaderboardMetric metric, int position, int rank, int value) {
}
