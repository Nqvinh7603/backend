package com.vinhnq.api.profile.domain;

/**
 * A public leaderboard row. {@code position} is the paging key (unique), {@code rank} the displayed rank (ties share
 * it). Every listed member shows {@code name} and {@code avatarUrl} (what the header shows); {@code username} is set
 * only for a public profile (the web links to /u/&lt;username&gt;). {@code alias} (six characters, keyed hash of the
 * id) is always sent: the web matches the viewer's own row with it and renders "Học viên #&lt;alias&gt;" only
 * when the name is empty.
 */
public record LeaderboardRow(int position, int rank, String username, String name, String avatarUrl, String alias,
		int value) {
}
