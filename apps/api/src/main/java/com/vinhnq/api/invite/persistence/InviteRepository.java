package com.vinhnq.api.invite.persistence;

import com.vinhnq.api.invite.domain.Invite;
import com.vinhnq.api.invite.domain.InviteListItem;
import com.vinhnq.api.invite.domain.InviteStatus;
import com.vinhnq.api.invite.domain.InviteToken;
import com.vinhnq.api.user.domain.Role;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Repository;

@Repository
public class InviteRepository {

	private static final int LIST_LIMIT = 200;

	private final InviteJpaRepository jpa;

	InviteRepository(InviteJpaRepository jpa) {
		this.jpa = jpa;
	}

	public Invite insert(String email, Role role, InviteToken token, long invitedBy, Instant expiresAt) {
		UUID id = UUID.randomUUID();
		jpa.insert(id, email, role.name(), token.hash(), invitedBy, expiresAt);
		return findById(id).orElseThrow();
	}

	public Optional<Invite> findById(UUID id) {
		return jpa.findById(id).map(InviteEntity::toDomain);
	}

	public Optional<Invite> findByToken(InviteToken token) {
		return jpa.findByTokenHash(token.hash()).map(InviteEntity::toDomain);
	}

	/** Not accepted and not revoked (may be expired), newest first. */
	public List<Invite> findOpenByEmail(String email) {
		return jpa.findOpenByEmail(email).stream().map(InviteEntity::toDomain).toList();
	}

	/** Newest first; null status means all. */
	public List<InviteListItem> findByStatus(InviteStatus status) {
		String filter = status == null ? "all" : status.name().toLowerCase(Locale.ROOT);
		return jpa.findByStatusWithInviter(filter, PageRequest.of(0, LIST_LIMIT))
			.stream()
			.map(row -> new InviteListItem(((InviteEntity) row[0]).toDomain(), (String) row[1]))
			.toList();
	}

	public boolean revoke(UUID id) {
		return jpa.revoke(id) == 1;
	}

	public boolean accept(UUID id, long userId) {
		return jpa.accept(id, userId) == 1;
	}

}
