package com.vinhnq.api.rbac.persistence;

import com.vinhnq.api.rbac.domain.Permission;
import com.vinhnq.api.rbac.domain.RoleDefinition;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.util.Set;
import lombok.AccessLevel;
import lombok.NoArgsConstructor;
import org.hibernate.annotations.Immutable;

@Entity
@Immutable
@Table(name = "role")
@NoArgsConstructor(access = AccessLevel.PROTECTED)
class RoleEntity {

	@Id
	private Long id;

	private String key;

	private String name;

	private String description;

	private int rank;

	private boolean system;

	long id() {
		return id;
	}

	RoleDefinition toDomain(Set<Permission> permissions) {
		return new RoleDefinition(id, key, name, description, rank, system, permissions);
	}

}
