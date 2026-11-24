package com.vinhnq.api.progress.persistence;

import com.vinhnq.api.progress.domain.Progress;
import com.vinhnq.api.progress.domain.ProgressDocument;
import org.springframework.stereotype.Repository;

/** Persistence port for progress; optimistic concurrency is enforced in SQL. */
@Repository
public class ProgressRepository {

	private final UserProgressJpaRepository jpa;

	ProgressRepository(UserProgressJpaRepository jpa) {
		this.jpa = jpa;
	}

	public Progress find(long userId) {
		return jpa.findByUserId(userId).map(UserProgressEntity::toDomain).orElse(Progress.NONE);
	}

	/** @return true if stored, false if {@code baseVersion} is no longer current. */
	public boolean saveIfVersion(long userId, long baseVersion, ProgressDocument document) {
		int updated = baseVersion == 0 ? jpa.insertFirst(userId, document.json())
				: jpa.updateIfVersion(userId, baseVersion, document.json());
		return updated == 1;
	}

}
