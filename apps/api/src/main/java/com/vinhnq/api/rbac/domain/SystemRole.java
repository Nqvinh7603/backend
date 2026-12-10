package com.vinhnq.api.rbac.domain;

/**
 * Built-in roles (cannot be deleted). OWNER (100) and MEMBER (10, "no staff role") are fixed; ADMIN (80), EDITOR (50),
 * MODERATOR (40) and CONTRIBUTOR (20) keep their rank and only OWNER edits their permissions. Pro, Max and guests are
 * not roles: they are audiences derived from subscriptions (access module).
 */
public enum SystemRole {

	OWNER, ADMIN, EDITOR, MODERATOR, CONTRIBUTOR, MEMBER;

	public static final int OWNER_RANK = 100;

	public String key() {
		return name();
	}

	public boolean is(String roleKey) {
		return name().equals(roleKey);
	}

}
