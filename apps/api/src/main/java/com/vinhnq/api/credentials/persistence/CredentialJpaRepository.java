package com.vinhnq.api.credentials.persistence;

import java.util.Optional;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

interface CredentialJpaRepository extends Repository<PasswordCredentialEntity, Long> {

	Optional<PasswordCredentialEntity> findByUserId(long userId);

	@Modifying(flushAutomatically = true, clearAutomatically = true)
	@Query(nativeQuery = true, value = """
			insert into password_credential (user_id, password_hash, verified_at)
			values (:userId, :hash, case when :verified then now() end)
			on conflict (user_id) do update
			set password_hash = excluded.password_hash, verified_at = excluded.verified_at, updated_at = now()
			""")
	int save(long userId, String hash, boolean verified);

	@Modifying(flushAutomatically = true, clearAutomatically = true)
	@Query(nativeQuery = true, value = """
			update password_credential set verified_at = now(), updated_at = now()
			where user_id = :userId and verified_at is null
			""")
	int markVerified(long userId);

	@Modifying(flushAutomatically = true, clearAutomatically = true)
	@Query(nativeQuery = true, value = """
			update password_credential set password_hash = :hash, updated_at = now() where user_id = :userId
			""")
	int rehash(long userId, String hash);

	@Modifying(flushAutomatically = true, clearAutomatically = true)
	@Query(nativeQuery = true,
			value = "delete from password_credential where user_id = :userId and verified_at is null")
	int deleteUnverified(long userId);

}
