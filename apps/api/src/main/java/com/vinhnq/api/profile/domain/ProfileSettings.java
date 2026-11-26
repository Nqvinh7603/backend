package com.vinhnq.api.profile.domain;

/** The owner's view of their profile switch; {@code username} is null until chosen. */
public record ProfileSettings(String username, boolean isPublic) {
}
