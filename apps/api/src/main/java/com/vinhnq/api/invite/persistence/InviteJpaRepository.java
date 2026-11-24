package com.vinhnq.api.invite.persistence;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

interface InviteJpaRepository extends Repository<InviteEntity, UUID> {

	Optional<InviteEntity> findById(UUID id);

	@Query(nativeQuery = true, value = "select * from invite where token_hash = :tokenHash")
	Optional<InviteEntity> findByTokenHash(String tokenHash);

	@Query(nativeQuery = true, value = """
			select * from invite
			where email = :email and accepted_at is null and revoked_at is null
			order by created_at desc
			""")
	List<InviteEntity> findOpenByEmail(String email);

	/**
	 * Rows are {InviteEntity, inviter email}. {@code status} is pending|accepted|revoked|expired, or 'all'; same
	 * precedence as {@code Invite.status}.
	 */
	@Query("""
			select i, u.email from InviteEntity i
			left join AppUserEntity u on u.id = i.invitedBy
			where :status = 'all' or :status = case
			    when i.acceptedAt is not null then 'accepted'
			    when i.revokedAt is not null then 'revoked'
			    when i.expiresAt <= current_timestamp then 'expired'
			    else 'pending' end
			order by i.createdAt desc
			""")
	List<Object[]> findByStatusWithInviter(String status, Pageable pageable);

	@Modifying(flushAutomatically = true, clearAutomatically = true)
	@Query(nativeQuery = true, value = """
			insert into invite (id, email, role, token_hash, invited_by, created_at, expires_at)
			values (:id, :email, :role, :tokenHash, :invitedBy, now(), :expiresAt)
			""")
	int insert(UUID id, String email, String role, String tokenHash, long invitedBy, Instant expiresAt);

	@Modifying(flushAutomatically = true, clearAutomatically = true)
	@Query(nativeQuery = true, value = """
			update invite set revoked_at = now()
			where id = :id and accepted_at is null and revoked_at is null
			""")
	int revoke(UUID id);

	/** Conditional, so an invite can be accepted exactly once and only while pending. */
	@Modifying(flushAutomatically = true, clearAutomatically = true)
	@Query(nativeQuery = true, value = """
			update invite set accepted_at = now(), accepted_by = :userId
			where id = :id and accepted_at is null and revoked_at is null and expires_at > now()
			""")
	int accept(UUID id, long userId);

}
