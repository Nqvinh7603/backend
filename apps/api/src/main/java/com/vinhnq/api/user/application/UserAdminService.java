package com.vinhnq.api.user.application;

import com.vinhnq.api.audit.application.AuditService;
import com.vinhnq.api.rbac.application.RoleService;
import com.vinhnq.api.rbac.domain.Actor;
import com.vinhnq.api.rbac.domain.RoleDefinition;
import com.vinhnq.api.shared.domain.NotFoundException;
import com.vinhnq.api.shared.domain.PageResult;
import com.vinhnq.api.shared.security.SessionTerminator;
import com.vinhnq.api.user.domain.AppUser;
import com.vinhnq.api.user.domain.UserChange;
import com.vinhnq.api.user.domain.UserPolicy;
import com.vinhnq.api.user.domain.UserSearch;
import com.vinhnq.api.user.domain.UserStatus;
import com.vinhnq.api.user.persistence.UserRepository;
import java.util.Map;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** User management: listing, role and status changes (audited). */
@Service
public class UserAdminService {

	private final UserRepository users;

	private final RoleService roles;

	private final AuditService audit;

	private final SessionTerminator sessions;

	UserAdminService(UserRepository users, RoleService roles, AuditService audit, SessionTerminator sessions) {
		this.users = users;
		this.roles = roles;
		this.audit = audit;
		this.sessions = sessions;
	}

	@Transactional(readOnly = true)
	public PageResult<AppUser> search(UserSearch search) {
		return users.search(search);
	}

	@Transactional
	public AppUser change(Actor actor, long targetId, UserChange change) {
		AppUser target = users.findById(targetId).orElseThrow(() -> new NotFoundException("No user " + targetId));
		RoleDefinition newRole = change.changesRole() ? roles.resolve(change.roleId(), change.roleKey()) : null;
		UserPolicy.checkCanChange(actor, target, newRole, change.status());
		if (newRole != null && newRole.id() != target.role().id()) {
			users.updateRole(targetId, newRole.id());
			audit.record(actor.userId(), "user.role", target(targetId),
					Map.of("from", target.role().key(), "to", newRole.key()));
		}
		if (change.status() != null && change.status() != target.status()) {
			changeStatus(actor, target, change.status());
		}
		return users.findById(targetId).orElseThrow();
	}

	private void changeStatus(Actor actor, AppUser target, UserStatus status) {
		users.updateStatus(target.id(), status);
		audit.record(actor.userId(), "user.status", target(target.id()),
				Map.of("from", target.status(), "to", status));
		if (status == UserStatus.DISABLED) {
			sessions.terminateAll(target.id());
		}
	}

	private static String target(long userId) {
		return "user:" + userId;
	}

}
