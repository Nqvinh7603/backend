package com.vinhnq.api.invite.persistence;

import com.vinhnq.api.invite.domain.Invite;
import com.vinhnq.api.invite.domain.InviteListItem;
import com.vinhnq.api.invite.domain.InviteStatus;
import com.vinhnq.api.invite.domain.InviteToken;
import com.vinhnq.api.shared.domain.PageResult;
import java.time.Duration;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.UUID;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Repository;

@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class InviteRepository {

	private final InviteJpaRepository jpa;

	/** Expiry is computed by the database from its own clock, like {@code created_at}. */
	public Invite insert(String email, long roleId, InviteToken token, long invitedBy, Duration ttl, boolean grantPro,
			Integer proDays) {
		UUID id = UUID.randomUUID();
		jpa.insert(id, email, roleId, token.hash(), invitedBy, ttl.toSeconds(), grantPro, grantPro ? proDays : null);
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

	/** Page {@code page} (0-based), newest first; null status means all. */
	public PageResult<InviteListItem> findByStatus(InviteStatus status, int page, int size) {
		String filter = status == null ? "all" : status.name().toLowerCase(Locale.ROOT);
		Page<Object[]> rows = jpa.findByStatusWithInviter(filter, PageRequest.of(page, size));
		return new PageResult<>(rows.stream()
			.map(row -> new InviteListItem(((InviteEntity) row[0]).toDomain(), (String) row[1]))
			.toList(), page, size, rows.getTotalElements());
	}

	public boolean revoke(UUID id) {
		return jpa.revoke(id) == 1;
	}

	public boolean accept(UUID id, long userId) {
		return jpa.accept(id, userId) == 1;
	}

}
