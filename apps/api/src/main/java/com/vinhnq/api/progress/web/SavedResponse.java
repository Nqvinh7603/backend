package com.vinhnq.api.progress.web;

import com.vinhnq.api.progress.domain.Progress;
import java.time.Instant;

record SavedResponse(long version, Instant updatedAt) {

	static SavedResponse from(Progress progress) {
		return new SavedResponse(progress.version(), progress.updatedAt());
	}

}
