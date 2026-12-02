package com.vinhnq.api.invite.domain;

import java.time.Instant;
import java.util.UUID;

/**
 * Raised when a member accepts an invite (in the accepting transaction). The Pro module grants the bundled Pro period
 * from it, so the invite module no longer calls into Pro. {@code proUntil} is fixed at acceptance (null = no end).
 */
public record InviteAccepted(UUID inviteId, long userId, long invitedBy, boolean grantPro, Instant proUntil) {
}
