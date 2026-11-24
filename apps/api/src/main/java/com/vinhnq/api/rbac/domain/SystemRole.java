package com.vinhnq.api.rbac.domain;

/** Seeded roles. OWNER (100) and MEMBER (10) are fixed; ADMIN (80) and EDITOR (50) permissions are OWNER-editable. */
public enum SystemRole {

	OWNER, ADMIN, EDITOR, MEMBER;

	public static final int OWNER_RANK = 100;

	public String key() {
		return name();
	}

	public boolean is(String roleKey) {
		return name().equals(roleKey);
	}

}
