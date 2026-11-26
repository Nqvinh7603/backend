package com.vinhnq.api.profile.domain;

/** {@code position} is the paging key (unique), {@code rank} the displayed rank (ties share it). */
public record LeaderboardRow(int position, int rank, String username, String name, String avatarUrl, int value) {
}
