package com.vinhnq.api.profile.domain;

/**
 * The owner's view of their profile switches; {@code username} is null until chosen. {@code leaderboardHidden}: off
 * every public board (by default a member shows there anonymously, or by name with a public profile).
 */
public record ProfileSettings(String username, boolean isPublic, boolean leaderboardHidden) {
}
