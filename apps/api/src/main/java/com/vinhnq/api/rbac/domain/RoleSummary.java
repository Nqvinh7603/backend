package com.vinhnq.api.rbac.domain;

/** A role as other features see it. */
public record RoleSummary(long id, String key, String name, int rank) {

	public boolean isOwner() {
		return SystemRole.OWNER.is(key);
	}

}
