package com.vinhnq.api.credentials.persistence;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

interface AuthTokenJpaRepository extends Repository<AuthTokenEntity, UUID> {

	@Modifying(flushAutomatically = true)
	@Query(nativeQuery = true, value = """
			insert into auth_token (id, user_id, purpose, token_hash, created_at, expires_at)
			values (:id, :userId, :purpose, :hash, now(), now() + :ttlSeconds * interval '1 second')
			""")
	int insert(UUID id, long userId, String purpose, String hash, long ttlSeconds);

	@Modifying(flushAutomatically = true)
	@Query(nativeQuery = true, value = """
			update auth_token set used_at = now()
			where user_id = :userId and purpose = :purpose and used_at is null
			""")
	int invalidateOutstanding(long userId, String purpose);

	/** Atomic one-time use: 1 row updated means this caller consumed a valid token. */
	@Modifying(flushAutomatically = true)
	@Query(nativeQuery = true, value = """
			update auth_token set used_at = now()
			where token_hash = :hash and purpose = :purpose and used_at is null and expires_at > now()
			""")
	int consume(String hash, String purpose);

	@Query(nativeQuery = true, value = "select * from auth_token where token_hash = :hash")
	Optional<AuthTokenEntity> findByHash(String hash);

	@Query(nativeQuery = true, value = """
			select * from auth_token
			where token_hash = :hash and purpose = :purpose and used_at is null and expires_at > now()
			""")
	Optional<AuthTokenEntity> findUsable(String hash, String purpose);

	@Modifying
	@Query(nativeQuery = true, value = "delete from auth_token where expires_at < :before")
	int deleteExpiredBefore(Instant before);

}
