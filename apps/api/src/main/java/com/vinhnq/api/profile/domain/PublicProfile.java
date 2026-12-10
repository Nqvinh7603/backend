package com.vinhnq.api.profile.domain;

import java.time.Instant;

/** {@code verifiedLevel}: the Max "verified level" badge from the level test, null when not shown. */
public record PublicProfile(String username, String name, String avatarUrl, Instant joinedAt, ProfileStats stats,
		Instant computedAt, VerifiedLevel verifiedLevel) {

	/** Latest level-test level without anti-cheat flags ({@code junior | middle | senior}) and when it finished. */
	public record VerifiedLevel(String level, Instant verifiedAt) {
	}

}
