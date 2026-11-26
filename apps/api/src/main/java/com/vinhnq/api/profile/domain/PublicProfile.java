package com.vinhnq.api.profile.domain;

import java.time.Instant;

public record PublicProfile(String username, String name, String avatarUrl, Instant joinedAt, ProfileStats stats,
		Instant computedAt) {
}
