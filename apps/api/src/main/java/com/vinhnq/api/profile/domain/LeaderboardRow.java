package com.vinhnq.api.profile.domain;

/**
 * A public leaderboard row. {@code position} is the paging key (unique), {@code rank} the displayed rank (ties share
 * it). A member with a public profile shows {@code username}, {@code name}, {@code avatarUrl} and no alias; everyone
 * else shows only {@code alias} (six characters, keyed hash of the id: the web renders "Học viên #&lt;alias&gt;").
 */
public record LeaderboardRow(int position, int rank, String username, String name, String avatarUrl, String alias,
		int value) {
}
