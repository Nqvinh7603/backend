package com.vinhnq.api.invite.domain;

import com.vinhnq.api.user.domain.Role;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;

public record Invite(UUID id, String email, Role role, long invitedBy, Instant createdAt, Instant expiresAt,
		Instant acceptedAt, Long acceptedBy, Instant revokedAt) {

	public static final Duration TTL = Duration.ofDays(7);

	/** Same precedence as the SQL filter: accepted, then revoked, then expired. */
	public InviteStatus status(Instant now) {
		if (acceptedAt != null) {
			return InviteStatus.ACCEPTED;
		}
		if (revokedAt != null) {
			return InviteStatus.REVOKED;
		}
		return expiresAt.isAfter(now) ? InviteStatus.PENDING : InviteStatus.EXPIRED;
	}

	public boolean isPending(Instant now) {
		return status(now) == InviteStatus.PENDING;
	}

	/** {@code nam@gmail.com} becomes {@code n***@gmail.com}. */
	public String maskedEmail() {
		int at = email.indexOf('@');
		return at <= 0 ? "***" : email.charAt(0) + "***" + email.substring(at);
	}

}
