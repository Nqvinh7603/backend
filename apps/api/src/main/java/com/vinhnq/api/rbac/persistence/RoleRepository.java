package com.vinhnq.api.rbac.persistence;

import com.vinhnq.api.rbac.domain.Permission;
import com.vinhnq.api.rbac.domain.RoleDefinition;
import com.vinhnq.api.rbac.domain.RoleDraft;
import com.vinhnq.api.rbac.domain.RoleView;
import java.util.EnumSet;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Repository;

@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class RoleRepository {

	private final RoleJpaRepository jpa;

	public Optional<RoleDefinition> findById(long id) {
		return jpa.findById(id).map(r -> r.toDomain(permissionsOf(r.id())));
	}

	public Optional<RoleDefinition> findByKey(String key) {
		return jpa.findByKey(key).map(r -> r.toDomain(permissionsOf(r.id())));
	}

	/** All roles, highest rank first, in three queries regardless of the number of roles. */
	public List<RoleView> findAllWithMembers() {
		Map<Long, Set<Permission>> permissions = new HashMap<>();
		for (Object[] row : jpa.allPermissionKeys()) {
			Permission.fromKey((String) row[1])
				.ifPresent(p -> permissions.computeIfAbsent(((Number) row[0]).longValue(), k -> EnumSet.noneOf(
						Permission.class)).add(p));
		}
		Map<Long, Long> members = jpa.memberCounts()
			.stream()
			.collect(Collectors.toMap(row -> ((Number) row[0]).longValue(), row -> ((Number) row[1]).longValue()));
		return jpa.findAllByRank()
			.stream()
			.map(r -> new RoleView(r.toDomain(permissions.getOrDefault(r.id(), Set.of())),
					members.getOrDefault(r.id(), 0L)))
			.toList();
	}

	public Set<Permission> permissionsOf(long roleId) {
		Set<Permission> result = EnumSet.noneOf(Permission.class);
		jpa.permissionKeys(roleId).forEach(key -> Permission.fromKey(key).ifPresent(result::add));
		return result;
	}

	public long countMembers(long roleId) {
		return jpa.countMembers(roleId);
	}

	/** Active users whose role grants {@code permission}. */
	public long countActiveHolders(Permission permission) {
		return jpa.countActiveHolders(permission.key());
	}

	public long countPendingInvites(long roleId) {
		return jpa.countPendingInvites(roleId);
	}

	public RoleDefinition insert(RoleDraft draft) {
		jpa.insert(draft.key(), draft.name(), draft.description(), draft.rank());
		RoleDefinition created = findByKey(draft.key()).orElseThrow();
		replacePermissions(created.id(), draft.permissions());
		return findById(created.id()).orElseThrow();
	}

	public RoleDefinition update(long id, String name, String description, int rank, Set<Permission> permissions) {
		jpa.update(id, name, description, rank);
		replacePermissions(id, permissions);
		return findById(id).orElseThrow();
	}

	public boolean delete(long id) {
		return jpa.delete(id) == 1;
	}

	private void replacePermissions(long roleId, Set<Permission> permissions) {
		jpa.clearPermissions(roleId);
		permissions.forEach(p -> jpa.addPermission(roleId, p.key()));
	}

}
