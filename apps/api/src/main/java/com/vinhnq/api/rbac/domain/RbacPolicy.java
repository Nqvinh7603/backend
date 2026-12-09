package com.vinhnq.api.rbac.domain;

import com.vinhnq.api.shared.domain.ForbiddenException;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/**
 * Separation and anti-escalation constraints. Hierarchy is by rank: an actor only manages roles (and users) ranked
 * strictly below their own, and can only hand out permissions they hold. OWNER (rank 100) is never granted through
 * the API, so only OWNER can make ADMINs (80) and nobody can make OWNERs.
 */
public final class RbacPolicy {

	private RbacPolicy() {
	}

	public static void require(Actor actor, Permission permission) {
		if (!actor.has(permission)) {
			throw new ForbiddenException("Missing permission " + permission.key());
		}
	}

	/** Giving {@code role} to a user, or inviting someone with it. */
	public static void checkCanAssign(Actor actor, RoleDefinition role) {
		if (role.isOwner()) {
			throw new ForbiddenException("OWNER is only granted through OWNER_EMAILS");
		}
		requireNoOwnerOnly(role.permissions());
		requireBelow(actor, role.rank(), "assign the role " + role.key());
		requireHeld(actor, role.permissions());
	}

	public static void checkCanCreate(Actor actor, RoleDraft draft) {
		require(actor, Permission.ROLES_MANAGE);
		requireBelow(actor, draft.rank(), "create a role with rank " + draft.rank());
		requireNoOwnerOnly(draft.permissions());
		requireHeld(actor, draft.permissions());
	}

	/** System roles: OWNER and MEMBER are fixed; ADMIN and EDITOR keep their rank, and only OWNER edits them. */
	public static void checkCanEdit(Actor actor, RoleDefinition role, RoleDraft change) {
		require(actor, Permission.ROLES_MANAGE);
		// Already implied by the rank rules; said plainly so nobody can cut their own way back into /admin/access.
		if (actor.role().id() == role.id()) {
			throw new ForbiddenException("You cannot change your own role; ask someone ranked above you");
		}
		if (role.system()) {
			checkSystemRoleEdit(actor, role, change);
		}
		else {
			requireBelow(actor, role.rank(), "edit the role " + role.key());
			if (change.rank() != null) {
				requireBelow(actor, change.rank(), "give a role rank " + change.rank());
			}
		}
		if (change.permissions() != null) {
			requireNoOwnerOnly(change.permissions());
		}
		requireHeld(actor, change.permissions() != null ? change.permissions() : role.permissions());
	}

	public static void checkCanDelete(Actor actor, RoleDefinition role) {
		require(actor, Permission.ROLES_MANAGE);
		if (role.system()) {
			throw new ForbiddenException("System roles cannot be deleted");
		}
		requireBelow(actor, role.rank(), "delete the role " + role.key());
	}

	private static void checkSystemRoleEdit(Actor actor, RoleDefinition role, RoleDraft change) {
		if (role.isOwner() || SystemRole.MEMBER.is(role.key())) {
			throw new ForbiddenException("The system role " + role.key() + " cannot be changed");
		}
		if (!actor.isOwner()) {
			throw new ForbiddenException("Only the owner can change the system role " + role.key());
		}
		if (change.rank() != null && change.rank() != role.rank()) {
			throw new ForbiddenException("The rank of a system role cannot be changed");
		}
	}

	private static void requireBelow(Actor actor, int rank, String what) {
		if (rank >= SystemRole.OWNER_RANK) {
			throw new ForbiddenException("Rank " + SystemRole.OWNER_RANK + " is reserved for OWNER");
		}
		if (rank >= actor.role().rank()) {
			throw new ForbiddenException("You cannot " + what + ": its rank must be below yours ("
					+ actor.role().rank() + ")");
		}
	}

	/** Owner-only permissions stay with the OWNER role, whoever asks. */
	private static void requireNoOwnerOnly(Set<Permission> permissions) {
		List<String> ownerOnly = permissions.stream().filter(Permission::ownerOnly).map(Permission::key).sorted().toList();
		if (!ownerOnly.isEmpty()) {
			throw new ForbiddenException("Only the owner may hold " + ownerOnly);
		}
	}

	private static void requireHeld(Actor actor, Set<Permission> permissions) {
		Set<Permission> missing = new HashSet<>(permissions);
		missing.removeAll(actor.permissions());
		if (!missing.isEmpty()) {
			throw new ForbiddenException("You cannot grant permissions you do not hold: "
					+ missing.stream().map(Permission::key).sorted().toList());
		}
	}

}
