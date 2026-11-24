package com.vinhnq.api.user.application;

import com.vinhnq.api.audit.application.AuditService;
import com.vinhnq.api.shared.domain.NotFoundException;
import com.vinhnq.api.shared.domain.PageResult;
import com.vinhnq.api.shared.security.SessionTerminator;
import com.vinhnq.api.user.domain.AppUser;
import com.vinhnq.api.user.domain.RolePolicy;
import com.vinhnq.api.user.domain.UserChange;
import com.vinhnq.api.user.domain.UserSearch;
import com.vinhnq.api.user.domain.UserStatus;
import com.vinhnq.api.user.persistence.UserRepository;
import java.util.Map;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** User management for ADMIN/OWNER: listing, role and status changes (audited). */
@Service
public class UserAdminService {

	private final UserRepository users;

	private final AuditService audit;

	private final SessionTerminator sessions;

	UserAdminService(UserRepository users, AuditService audit, SessionTerminator sessions) {
		this.users = users;
		this.audit = audit;
		this.sessions = sessions;
	}

	@Transactional(readOnly = true)
	public PageResult<AppUser> search(UserSearch search) {
		return users.search(search);
	}

	@Transactional
	public AppUser change(AppUser actor, long targetId, UserChange change) {
		AppUser target = users.findById(targetId).orElseThrow(() -> new NotFoundException("No user " + targetId));
		RolePolicy.checkCanManage(actor, target, change.role());
		if (change.role() != null && change.role() != target.role()) {
			users.updateRole(targetId, change.role());
			audit.record(actor.id(), "user.role", target(targetId), Map.of("from", target.role(), "to", change.role()));
		}
		if (change.status() != null && change.status() != target.status()) {
			changeStatus(actor, target, change.status());
		}
		return users.findById(targetId).orElseThrow();
	}

	private void changeStatus(AppUser actor, AppUser target, UserStatus status) {
		users.updateStatus(target.id(), status);
		audit.record(actor.id(), "user.status", target(target.id()), Map.of("from", target.status(), "to", status));
		if (status == UserStatus.DISABLED) {
			sessions.terminateAll(target.googleSub());
		}
	}

	private static String target(long userId) {
		return "user:" + userId;
	}

}
