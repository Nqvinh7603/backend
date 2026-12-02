package com.vinhnq.api.invite.persistence;

import com.vinhnq.api.invite.domain.Invite;
import com.vinhnq.api.rbac.domain.RoleSummary;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;
import lombok.AccessLevel;
import lombok.NoArgsConstructor;
import org.hibernate.annotations.Formula;
import org.hibernate.annotations.Immutable;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Immutable
@Table(name = "invite")
@NoArgsConstructor(access = AccessLevel.PROTECTED)
class InviteEntity {

	@Id
	private UUID id;

	private String email;

	@Column(name = "role_id")
	private Long roleId;

	@Formula("(select r.key from role r where r.id = role_id)")
	private String roleKey;

	@Formula("(select r.name from role r where r.id = role_id)")
	private String roleName;

	@Formula("(select r.rank from role r where r.id = role_id)")
	private Integer roleRank;

	@Column(name = "token_hash", length = 64)
	@JdbcTypeCode(SqlTypes.CHAR)
	private String tokenHash;

	@Column(name = "invited_by")
	private long invitedBy;

	@Column(name = "created_at")
	private Instant createdAt;

	@Column(name = "expires_at")
	private Instant expiresAt;

	@Column(name = "accepted_at")
	private Instant acceptedAt;

	@Column(name = "accepted_by")
	private Long acceptedBy;

	@Column(name = "revoked_at")
	private Instant revokedAt;

	@Column(name = "grant_pro")
	private boolean grantPro;

	@Column(name = "pro_days")
	private Integer proDays;

	Invite toDomain() {
		RoleSummary role = roleId == null ? null : new RoleSummary(roleId, roleKey, roleName, roleRank);
		return new Invite(id, email, role, invitedBy, createdAt, expiresAt, acceptedAt, acceptedBy, revokedAt,
				grantPro, proDays);
	}

}
