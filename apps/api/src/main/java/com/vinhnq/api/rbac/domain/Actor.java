package com.vinhnq.api.rbac.domain;

import java.util.Set;

/** Who is acting: their user id, role and the permissions of that role. */
public record Actor(long userId, RoleSummary role, Set<Permission> permissions) {

	public Actor {
		permissions = Set.copyOf(permissions);
	}

	public boolean has(Permission permission) {
		return permissions.contains(permission);
	}

	public boolean isOwner() {
		return role.isOwner();
	}

}
