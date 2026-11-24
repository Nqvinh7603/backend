package com.vinhnq.api.user.domain;

/** Requested admin change; null fields stay as they are. */
public record UserChange(Role role, UserStatus status) {

	public boolean isEmpty() {
		return role == null && status == null;
	}

}
