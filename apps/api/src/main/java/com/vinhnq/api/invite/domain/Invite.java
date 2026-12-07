package com.vinhnq.api.invite.domain;

import com.vinhnq.api.rbac.domain.RoleSummary;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;

/**
 * {@code role} is null only for finished invites whose custom role was deleted later. {@code grantPro}: accepting
 * also gives Pro, for {@code proDays} days (null = no end).
 */
public record Invite(UUID id, String email, RoleSummary role, Long invitedBy, Instant createdAt, Instant expiresAt,
		Instant acceptedAt, Long acceptedBy, Instant revokedAt, boolean grantPro, Integer proDays) {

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
