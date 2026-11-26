package com.vinhnq.api.pro.domain;

import com.vinhnq.api.rbac.domain.Actor;
import com.vinhnq.api.rbac.domain.Permission;
import com.vinhnq.api.rbac.domain.RbacPolicy;
import com.vinhnq.api.shared.domain.ForbiddenException;

/** Same hierarchy as user management: act on users ranked strictly below you, never on yourself. */
public final class ProPolicy {

	private ProPolicy() {
	}

	public static void checkCanManage(Actor actor, long userId, int userRank) {
		RbacPolicy.require(actor, Permission.MEMBERS_APPROVE);
		if (actor.userId() == userId) {
			throw new ForbiddenException("You cannot change your own Pro access");
		}
		if (userRank >= actor.role().rank()) {
			throw new ForbiddenException("You can only manage users whose role ranks below yours");
		}
	}

	/** Staff who see every answer anyway: approvers and content managers. */
	public static boolean bypasses(java.util.Set<Permission> permissions) {
		return permissions.contains(Permission.MEMBERS_APPROVE) || permissions.contains(Permission.CONTENT_MANAGE);
	}

}
