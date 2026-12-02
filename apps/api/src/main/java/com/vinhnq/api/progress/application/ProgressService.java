package com.vinhnq.api.progress.application;

import com.vinhnq.api.progress.domain.Progress;
import com.vinhnq.api.progress.domain.ProgressDocument;
import com.vinhnq.api.progress.domain.SaveOutcome;
import com.vinhnq.api.progress.persistence.ProgressRepository;
import java.util.Collection;
import java.util.Map;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class ProgressService {

	private final ProgressRepository progress;

	@Transactional(readOnly = true)
	public Progress load(long userId) {
		return progress.find(userId);
	}

	/** Progress of many users in one query (leaderboard job). */
	@Transactional(readOnly = true)
	public Map<Long, Progress> loadAll(Collection<Long> userIds) {
		return progress.findAll(userIds);
	}

	/** Cheap freshness check for cached stats. */
	@Transactional(readOnly = true)
	public long version(long userId) {
		return progress.version(userId);
	}

	/** Saves only if {@code baseVersion} is still current; otherwise returns the current state to merge. */
	@Transactional
	public SaveOutcome save(long userId, long baseVersion, ProgressDocument document) {
		boolean saved = progress.saveIfVersion(userId, baseVersion, document);
		Progress current = progress.find(userId);
		return saved ? new SaveOutcome.Saved(current) : new SaveOutcome.Conflict(current);
	}

}
