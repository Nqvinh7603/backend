package com.vinhnq.api.idetoken.domain;

import java.time.Instant;

/** One personal access token as its owner sees it: never the secret, only a short prefix to recognise it. */
public record IdeToken(long id, String name, String prefix, Instant createdAt, Instant expiresAt, Instant lastUsedAt) {

	/** Tokens live 90 days; a member keeps at most 5 at once (one per machine / IDE is plenty). */
	public static final int TTL_DAYS = 90;

	public static final int MAX_ACTIVE = 5;

	/** Wire format: {@code sr_} + 43 URL-safe Base64 chars (32 random bytes). */
	public static final String SCHEME = "sr_";

}
