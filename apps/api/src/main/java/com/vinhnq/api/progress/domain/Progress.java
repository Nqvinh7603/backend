package com.vinhnq.api.progress.domain;

import java.time.Instant;

/**
 * A user's synced Store document. {@code data} is the raw JSON; {@code version} counts saves (0 = never saved).
 */
public record Progress(long version, String data, Instant updatedAt) {

	public static final Progress NONE = new Progress(0, null, null);

}
