package com.vinhnq.api.user.domain;

/** Requested admin change; null fields stay as they are. The new role is given by id or by key. */
public record UserChange(Long roleId, String roleKey, UserStatus status) {

	public boolean changesRole() {
		return roleId != null || (roleKey != null && !roleKey.isBlank());
	}

	public boolean isEmpty() {
		return !changesRole() && status == null;
	}

}
