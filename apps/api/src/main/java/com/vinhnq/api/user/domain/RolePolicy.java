package com.vinhnq.api.user.domain;

import com.vinhnq.api.shared.domain.ForbiddenException;

/**
 * Who may grant which role. OWNER is never granted through the API (only via OWNER_EMAILS) and an OWNER account is
 * never changed through it.
 */
public final class RolePolicy {

	private RolePolicy() {
	}

	public static void checkCanInvite(Role actor, Role invited) {
		requireAdmin(actor);
		if (invited == Role.OWNER) {
			throw new ForbiddenException("Nobody can invite an OWNER");
		}
		if (invited == Role.ADMIN && actor != Role.OWNER) {
			throw new ForbiddenException("Only the owner can invite an ADMIN");
		}
	}

	/** @param newRole the requested role, or null if the role is not being changed */
	public static void checkCanManage(AppUser actor, AppUser target, Role newRole) {
		requireAdmin(actor.role());
		if (actor.id() == target.id()) {
			throw new ForbiddenException("You cannot change your own account");
		}
		if (target.role() == Role.OWNER) {
			throw new ForbiddenException("An OWNER account cannot be changed");
		}
		if (newRole == Role.OWNER) {
			throw new ForbiddenException("OWNER cannot be granted through the API");
		}
		if (actor.role() != Role.OWNER) {
			checkAdminLimits(target, newRole);
		}
	}

	private static void checkAdminLimits(AppUser target, Role newRole) {
		if (target.role() == Role.ADMIN) {
			throw new ForbiddenException("Only the owner can change an ADMIN");
		}
		if (newRole == Role.ADMIN) {
			throw new ForbiddenException("Only the owner can grant ADMIN");
		}
	}

	private static void requireAdmin(Role actor) {
		if (!actor.isAtLeast(Role.ADMIN)) {
			throw new ForbiddenException("Requires ADMIN or OWNER");
		}
	}

}
