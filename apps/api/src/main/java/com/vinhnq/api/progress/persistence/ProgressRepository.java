package com.vinhnq.api.progress.persistence;

import com.vinhnq.api.progress.domain.Progress;
import com.vinhnq.api.progress.domain.ProgressDocument;
import java.util.Collection;
import java.util.Map;
import java.util.stream.Collectors;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Repository;

/** Persistence port for progress; optimistic concurrency is enforced in SQL. */
@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class ProgressRepository {

	private final UserProgressJpaRepository jpa;

	public Progress find(long userId) {
		return jpa.findByUserId(userId).map(UserProgressEntity::toDomain).orElse(Progress.NONE);
	}

	/** One statement for a batch of users; users without saved progress are absent. */
	public Map<Long, Progress> findAll(Collection<Long> userIds) {
		return userIds.isEmpty() ? Map.of()
				: jpa.findByUserIdIn(userIds)
					.stream()
					.collect(Collectors.toMap(UserProgressEntity::userId, UserProgressEntity::toDomain));
	}

	/** 0 when never saved. */
	public long version(long userId) {
		return jpa.findVersion(userId).orElse(0L);
	}

	/** @return true if stored, false if {@code baseVersion} is no longer current. */
	public boolean saveIfVersion(long userId, long baseVersion, ProgressDocument document) {
		int updated = baseVersion == 0 ? jpa.insertFirst(userId, document.json())
				: jpa.updateIfVersion(userId, baseVersion, document.json());
		return updated == 1;
	}

}
