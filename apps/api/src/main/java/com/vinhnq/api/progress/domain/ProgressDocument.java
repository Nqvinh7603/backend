package com.vinhnq.api.progress.domain;

import java.nio.charset.StandardCharsets;

/** A validated Store JSON payload, ready to be saved. */
public record ProgressDocument(String json) {

	public static final int MAX_BYTES = 512 * 1024;

	public static final int SUPPORTED_STORE_VERSION = 1;

	public ProgressDocument {
		if (json == null || json.isBlank()) {
			throw new InvalidProgressException("data is required");
		}
		if (json.getBytes(StandardCharsets.UTF_8).length > MAX_BYTES) {
			throw new ProgressTooLargeException(MAX_BYTES);
		}
	}

}
