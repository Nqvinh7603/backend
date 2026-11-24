package com.vinhnq.api.progress.application;

import com.vinhnq.api.progress.domain.Progress;
import com.vinhnq.api.progress.domain.ProgressDocument;
import com.vinhnq.api.progress.domain.SaveOutcome;
import com.vinhnq.api.progress.persistence.ProgressRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ProgressService {

	private final ProgressRepository progress;

	ProgressService(ProgressRepository progress) {
		this.progress = progress;
	}

	@Transactional(readOnly = true)
	public Progress load(long userId) {
		return progress.find(userId);
	}

	/** Saves only if {@code baseVersion} is still current; otherwise returns the current state to merge. */
	@Transactional
	public SaveOutcome save(long userId, long baseVersion, ProgressDocument document) {
		boolean saved = progress.saveIfVersion(userId, baseVersion, document);
		Progress current = progress.find(userId);
		return saved ? new SaveOutcome.Saved(current) : new SaveOutcome.Conflict(current);
	}

}
