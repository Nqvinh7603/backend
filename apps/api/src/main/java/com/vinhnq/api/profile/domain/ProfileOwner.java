package com.vinhnq.api.profile.domain;

import java.time.Instant;

/** The account behind a public profile. */
public record ProfileOwner(long userId, String username, String name, String avatarUrl, Instant joinedAt) {
}
