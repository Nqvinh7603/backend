package com.vinhnq.api.comment.domain;

/**
 * How a commenter is shown: first name only (like accepted contributions), avatar, and the username only when their
 * learning profile is public (so the name can link to it).
 */
public record Author(long id, String name, String avatarUrl, String username) {

	public static String firstName(String name) {
		return name == null || name.isBlank() ? null : name.strip().split("\\s+")[0];
	}

}
