package com.vinhnq.api.content.domain;

import com.vinhnq.api.shared.domain.InvalidInputException;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Base64;

/**
 * Keyset position: the sort key of the last row of a page plus (type, slug) as the tie-breaker. Opaque to clients
 * (base64url); the sort is part of it so a cursor is never applied to another order.
 */
public record ContentCursor(ContentSort sort, String value, ContentType type, String slug) {

	private static final String SEP = "\u0000";

	public static ContentCursor after(ContentSort sort, Instant date, String sortTitle, ContentKey key) {
		String value = sort == ContentSort.TITLE ? sortTitle : Long.toString(date.toEpochMilli());
		return new ContentCursor(sort, value, key.type(), key.slug());
	}

	public Instant date() {
		return Instant.ofEpochMilli(Long.parseLong(value));
	}

	public String encode() {
		String raw = String.join(SEP, sort.key(), value, type.key(), slug);
		return Base64.getUrlEncoder().withoutPadding().encodeToString(raw.getBytes(StandardCharsets.UTF_8));
	}

	public static ContentCursor decode(String encoded) {
		if (encoded == null || encoded.isBlank()) {
			return null;
		}
		try {
			String[] parts = new String(Base64.getUrlDecoder().decode(encoded), StandardCharsets.UTF_8).split(SEP, -1);
			ContentSort sort = ContentSort.fromKey(parts[0]);
			ContentCursor cursor = new ContentCursor(sort, parts[1], ContentType.fromKey(parts[2]), parts[3]);
			if (sort != ContentSort.TITLE) {
				cursor.date();
			}
			return cursor;
		}
		catch (RuntimeException e) {
			throw new InvalidInputException("Invalid cursor");
		}
	}

}
