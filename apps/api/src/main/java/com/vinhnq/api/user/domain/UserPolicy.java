package com.vinhnq.api.user.domain;

import com.vinhnq.api.rbac.domain.Actor;
import com.vinhnq.api.rbac.domain.Permission;
import com.vinhnq.api.rbac.domain.RbacPolicy;
import com.vinhnq.api.rbac.domain.RoleDefinition;
import com.vinhnq.api.shared.domain.ForbiddenException;

/**
 * Rules for changing another user's role or status. With OWNER rank 100 and "only users ranked below you", nobody
 * can demote or disable an OWNER through the API, and no API path creates one, so the active owners from
 * OWNER_EMAILS always remain.
 */
public final class UserPolicy {

	private UserPolicy() {
	}

	/** @param newRole the requested role, or null when the role is not being changed */
	public static void checkCanChange(Actor actor, AppUser target, RoleDefinition newRole, UserStatus newStatus) {
		if (actor.userId() == target.id()) {
			throw new ForbiddenException("You cannot change your own account");
		}
		if (target.role().isOwner()) {
			throw new ForbiddenException("An OWNER account cannot be changed");
		}
		if (target.role().rank() >= actor.role().rank()) {
			throw new ForbiddenException("You can only manage users whose role ranks below yours");
		}
		if (newRole != null) {
			RbacPolicy.require(actor, Permission.ROLES_ASSIGN);
			RbacPolicy.checkCanAssign(actor, newRole);
		}
		if (newStatus != null) {
			RbacPolicy.require(actor, Permission.USERS_MANAGE);
		}
	}

}
