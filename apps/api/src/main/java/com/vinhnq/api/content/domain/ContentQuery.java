package com.vinhnq.api.content.domain;

import com.vinhnq.api.shared.domain.InvalidInputException;
import java.util.Set;

/**
 * Admin table filters. {@code status}: published, hidden, members, scheduled, featured or overridden (has any
 * override row). All filters are on the shared (both-language) status; language rows are shown per item.
 * {@code access} (free | pro) keeps questions with that effective (shared) access.
 */
public record ContentQuery(String text, ContentType type, String group, String status, String lang, ContentSort sort,
		ContentCursor cursor, int size, Access access) {

	public ContentQuery(String text, ContentType type, String group, String status, String lang, ContentSort sort,
			ContentCursor cursor, int size) {
		this(text, type, group, status, lang, sort, cursor, size, null);
	}

	public static final int MAX_SIZE = 100;

	private static final Set<String> STATUSES = Set.of("published", "hidden", "members", "scheduled", "featured",
			"overridden");

	public ContentQuery {
		text = text == null || text.isBlank() ? null : text.strip().toLowerCase(java.util.Locale.ROOT);
		group = group == null || group.isBlank() ? null : group;
		if (status != null && !status.isBlank() && !STATUSES.contains(status)) {
			throw new InvalidInputException("Unknown status filter " + status);
		}
		status = status == null || status.isBlank() ? null : status;
		if (lang != null && !lang.isBlank() && !lang.equals("vi") && !lang.equals("en")) {
			throw new InvalidInputException("lang must be vi or en");
		}
		lang = lang == null || lang.isBlank() ? null : lang;
		sort = sort == null ? ContentSort.NEWEST : sort;
		if (cursor != null && cursor.sort() != sort) {
			throw new InvalidInputException("The cursor belongs to another sort order");
		}
		if (size < 1 || size > MAX_SIZE) {
			throw new InvalidInputException("size must be between 1 and " + MAX_SIZE);
		}
	}

}
