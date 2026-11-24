package com.vinhnq.api.user.domain;

/** Admin user list filters; null means "any". {@code page} is 0-based. */
public record UserSearch(String query, Role role, UserStatus status, int page, int size) {
}
