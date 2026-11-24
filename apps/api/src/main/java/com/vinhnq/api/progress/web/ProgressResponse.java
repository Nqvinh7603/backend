package com.vinhnq.api.progress.web;

import com.fasterxml.jackson.annotation.JsonRawValue;
import com.vinhnq.api.progress.domain.Progress;
import java.time.Instant;

/** {@code data} is passed through as raw JSON (the browser Store), or null if never saved. */
record ProgressResponse(long version, @JsonRawValue String data, Instant updatedAt) {

	static ProgressResponse from(Progress progress) {
		return new ProgressResponse(progress.version(), progress.data(), progress.updatedAt());
	}

}
