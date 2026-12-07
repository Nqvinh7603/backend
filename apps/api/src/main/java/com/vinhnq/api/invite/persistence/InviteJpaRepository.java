package com.vinhnq.api.invite.persistence;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

interface InviteJpaRepository extends Repository<InviteEntity, UUID> {

	Optional<InviteEntity> findById(UUID id);

	@Query("select i from InviteEntity i where i.tokenHash = :tokenHash")
	Optional<InviteEntity> findByTokenHash(String tokenHash);

	@Query("""
			select i from InviteEntity i
			where i.email = :email and i.acceptedAt is null and i.revokedAt is null
			order by i.createdAt desc
			""")
	List<InviteEntity> findOpenByEmail(String email);

	/**
	 * Rows are {InviteEntity, inviter email}. {@code status} is pending|accepted|revoked|expired, or 'all'; same
	 * precedence as {@code Invite.status}. Newest first, id breaks ties; the count uses the same filter.
	 */
	@Query(value = """
			select i, u.email from InviteEntity i
			left join AppUserEntity u on u.id = i.invitedBy
			where :status = 'all'
			   or (:status = 'accepted' and i.acceptedAt is not null)
			   or (:status = 'revoked' and i.acceptedAt is null and i.revokedAt is not null)
			   or (:status = 'expired' and i.acceptedAt is null and i.revokedAt is null
			       and i.expiresAt <= current_timestamp)
			   or (:status = 'pending' and i.acceptedAt is null and i.revokedAt is null
			       and i.expiresAt > current_timestamp)
			order by i.createdAt desc, i.id desc
			""", countQuery = """
			select count(i) from InviteEntity i
			where :status = 'all'
			   or (:status = 'accepted' and i.acceptedAt is not null)
			   or (:status = 'revoked' and i.acceptedAt is null and i.revokedAt is not null)
			   or (:status = 'expired' and i.acceptedAt is null and i.revokedAt is null
			       and i.expiresAt <= current_timestamp)
			   or (:status = 'pending' and i.acceptedAt is null and i.revokedAt is null
			       and i.expiresAt > current_timestamp)
			""")
	Page<Object[]> findByStatusWithInviter(String status, Pageable pageable);

	@Modifying(flushAutomatically = true, clearAutomatically = true)
	@Query(nativeQuery = true, value = """
			insert into invite (id, email, role_id, token_hash, invited_by, created_at, expires_at, grant_pro, pro_days)
			values (:id, :email, :roleId, :tokenHash, :invitedBy, now(), now() + :ttlSeconds * interval '1 second',
			        :grantPro, cast(:proDays as int))
			""")
	int insert(UUID id, String email, long roleId, String tokenHash, long invitedBy, long ttlSeconds,
			boolean grantPro, Integer proDays);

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
