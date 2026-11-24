package com.vinhnq.api.rbac.domain;

import java.util.Set;

public record RoleDefinition(long id, String key, String name, String description, int rank, boolean system,
		Set<Permission> permissions) {

	public RoleDefinition {
		permissions = Set.copyOf(permissions);
	}

	public RoleSummary summary() {
		return new RoleSummary(id, key, name, rank);
	}

	public boolean isOwner() {
		return SystemRole.OWNER.is(key);
	}

}
