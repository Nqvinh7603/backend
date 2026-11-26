package com.vinhnq.api.comment.domain;

import com.vinhnq.api.rbac.domain.Actor;
import com.vinhnq.api.rbac.domain.Permission;
import com.vinhnq.api.rbac.domain.RbacPolicy;
import com.vinhnq.api.shared.domain.ForbiddenException;

/**
 * Same hierarchy as user management: a moderator acts on comments and accounts of people ranked strictly below
 * them, never on their own account (deleting your own comment goes through the author path).
 */
public final class ModerationPolicy {

	private ModerationPolicy() {
	}

	public static void checkCanModerate(Actor actor, long authorId, int authorRank) {
		RbacPolicy.require(actor, Permission.COMMENTS_MODERATE);
		if (actor.userId() == authorId) {
			throw new ForbiddenException("You cannot moderate your own comments or account");
		}
		if (authorRank >= actor.role().rank()) {
			throw new ForbiddenException("You can only moderate users whose role ranks below yours");
		}
	}

}
