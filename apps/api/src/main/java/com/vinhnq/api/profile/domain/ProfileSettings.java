package com.vinhnq.api.profile.domain;

/**
 * The owner's view of their profile switches; {@code username} is null until chosen. {@code leaderboardHidden}: off
 * every public board (by default a member shows there by short name and avatar, or by full name
 * with a link when the profile is public).
 */
public record ProfileSettings(String username, boolean isPublic, boolean leaderboardHidden) {
}
