package com.vinhnq.api.profile.domain;

/**
 * A stored leaderboard row with the member behind it. Server-side only: the user id never leaves the API (the
 * public row carries a keyed alias instead, see {@link LeaderboardRow}).
 *
 * @param isPublic the profile is public, so the row shows the name and links to /u/&lt;username&gt;
 */
public record BoardEntry(int position, int rank, long userId, String username, String name, String avatarUrl,
		boolean isPublic, int value) {

	public boolean named() {
		return isPublic && username != null;
	}

}
