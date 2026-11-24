package com.vinhnq.api.user.domain;

/** Admin user list filters; null means "any". {@code roleKey} is a role key. {@code page} is 0-based. */
public record UserSearch(String query, String roleKey, UserStatus status, int page, int size) {
}
