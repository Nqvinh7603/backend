package com.vinhnq.api.invite.persistence;

import com.vinhnq.api.invite.domain.Invite;
import com.vinhnq.api.user.domain.Role;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;
import org.hibernate.annotations.Immutable;

@Entity
@Immutable
@Table(name = "invite")
class InviteEntity {

	@Id
	private UUID id;

	private String email;

	@Enumerated(EnumType.STRING)
	private Role role;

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

	protected InviteEntity() {
	}

	Invite toDomain() {
		return new Invite(id, email, role, invitedBy, createdAt, expiresAt, acceptedAt, acceptedBy, revokedAt);
	}

}
