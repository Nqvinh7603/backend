package com.vinhnq.api.user.domain;

/** Declared from lowest to highest, so ordinal order is rank order. */
public enum Role {

	MEMBER, EDITOR, ADMIN, OWNER;

	public boolean outranks(Role other) {
		return compareTo(other) > 0;
	}

	public boolean isAtLeast(Role other) {
		return compareTo(other) >= 0;
	}

	public Role higherOf(Role other) {
		return other.outranks(this) ? other : this;
	}

}
