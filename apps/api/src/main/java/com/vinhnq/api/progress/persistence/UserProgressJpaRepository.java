package com.vinhnq.api.progress.persistence;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

interface UserProgressJpaRepository extends Repository<UserProgressEntity, Long> {

	Optional<UserProgressEntity> findByUserId(long userId);

	List<UserProgressEntity> findByUserIdIn(Collection<Long> userIds);

	@Query(nativeQuery = true, value = "select version from user_progress where user_id = :userId")
	Optional<Long> findVersion(long userId);

	/** First save: succeeds only if no row exists yet (base version 0). */
	@Modifying(flushAutomatically = true, clearAutomatically = true)
	@Query(nativeQuery = true, value = """
			insert into user_progress (user_id, data, version, updated_at)
			values (:userId, cast(:data as jsonb), 1, now())
			on conflict (user_id) do nothing
			""")
	int insertFirst(long userId, String data);

	/** Compare-and-set on version: 0 rows updated means someone else saved first. */
	@Modifying(flushAutomatically = true, clearAutomatically = true)
	@Query(nativeQuery = true, value = """
			update user_progress
			set data = cast(:data as jsonb), version = version + 1, updated_at = now()
			where user_id = :userId and version = :baseVersion
			""")
	int updateIfVersion(long userId, long baseVersion, String data);

}
