package com.vinhnq.api.rbac.application;

import com.vinhnq.api.audit.application.AuditService;
import com.vinhnq.api.rbac.domain.Actor;
import com.vinhnq.api.rbac.domain.Permission;
import com.vinhnq.api.rbac.domain.RbacPolicy;
import com.vinhnq.api.rbac.domain.RoleDefinition;
import com.vinhnq.api.rbac.domain.RoleDraft;
import com.vinhnq.api.rbac.domain.RoleView;
import com.vinhnq.api.rbac.domain.SystemRole;
import com.vinhnq.api.rbac.persistence.RoleRepository;
import com.vinhnq.api.shared.domain.ConflictException;
import com.vinhnq.api.shared.domain.InvalidInputException;
import com.vinhnq.api.shared.domain.NotFoundException;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/** Role catalogue and custom-role administration (audited). */
@Service
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class RoleService {

	private final RoleRepository roles;

	private final AuditService audit;

	@Transactional(readOnly = true)
	public List<RoleView> list() {
		return roles.findAllWithMembers();
	}

	@Transactional(readOnly = true)
	public RoleDefinition require(long id) {
		return roles.findById(id).orElseThrow(() -> new NotFoundException("No role " + id));
	}

	@Transactional(readOnly = true)
	public RoleDefinition require(SystemRole role) {
		return roles.findByKey(role.key()).orElseThrow();
	}

	/** By id if given, else by key; 400 if neither is given, 404 if unknown. */
	@Transactional(readOnly = true)
	public RoleDefinition resolve(Long id, String key) {
		if (id != null) {
			return require(id);
		}
		if (key == null || key.isBlank()) {
			throw new InvalidInputException("role or roleId is required");
		}
		String normalized = key.strip().toUpperCase(Locale.ROOT);
		return roles.findByKey(normalized).orElseThrow(() -> new NotFoundException("No role " + normalized));
	}

	@Transactional(readOnly = true)
	public Set<Permission> permissionsOf(long roleId) {
		return roles.permissionsOf(roleId);
	}

	@Transactional
	public RoleDefinition create(Actor actor, RoleDraft draft) {
		RoleDraft normalized = new RoleDraft(draft.key().strip().toUpperCase(Locale.ROOT), draft.name().strip(),
				draft.description() == null ? "" : draft.description().strip(), draft.rank(), draft.permissions());
		RbacPolicy.checkCanCreate(actor, normalized);
		if (roles.findByKey(normalized.key()).isPresent()) {
			throw new ConflictException("A role with key " + normalized.key() + " already exists");
		}
		RoleDefinition created = roles.insert(normalized);
		audit.record(actor.userId(), "role.create", target(created), Map.of("after", snapshot(created)));
		return created;
	}

	@Transactional
	public RoleDefinition update(Actor actor, long id, RoleDraft change) {
		RoleDefinition before = require(id);
		RbacPolicy.checkCanEdit(actor, before, change);
		RoleDefinition after = roles.update(id, valueOr(change.name(), before.name()),
				valueOr(change.description(), before.description()), valueOr(change.rank(), before.rank()),
				valueOr(change.permissions(), before.permissions()));
		requireAccessManagerLeft();
		String action = after.permissions().equals(before.permissions()) ? "role.update" : "role.permissions";
		audit.record(actor.userId(), action, target(after), Map.of("before", snapshot(before), "after",
				snapshot(after)));
		return after;
	}

	@Transactional
	public void delete(Actor actor, long id) {
		RoleDefinition role = require(id);
		RbacPolicy.checkCanDelete(actor, role);
		long members = roles.countMembers(id);
		if (members > 0) {
			throw new ConflictException("Role " + role.key() + " still has " + members + " member(s)");
		}
		if (roles.countPendingInvites(id) > 0) {
			throw new ConflictException("Role " + role.key() + " has pending invites; revoke them first");
		}
		roles.delete(id);
		audit.record(actor.userId(), "role.delete", target(role), Map.of("before", snapshot(role)));
	}

	/**
	 * Refuses (and rolls back) a change that leaves no active user able to manage roles: someone must always be able to
	 * open /admin/access and undo a mistake. OWNER holds every permission, so this bites only without an owner account.
	 */
	@Transactional(propagation = Propagation.MANDATORY)
	public void requireAccessManagerLeft() {
		if (roles.countActiveHolders(Permission.ROLES_MANAGE) == 0) {
			throw new ConflictException("Nobody active could manage roles after this change");
		}
	}

	private static Map<String, Object> snapshot(RoleDefinition role) {
		Map<String, Object> snapshot = new LinkedHashMap<>();
		snapshot.put("key", role.key());
		snapshot.put("name", role.name());
		snapshot.put("description", role.description());
		snapshot.put("rank", role.rank());
		snapshot.put("permissions", role.permissions().stream().map(Permission::key).sorted().toList());
		return snapshot;
	}

	private static <T> T valueOr(T value, T fallback) {
		return value != null ? value : fallback;
	}

	private static String target(RoleDefinition role) {
		return "role:" + role.id();
	}

}
