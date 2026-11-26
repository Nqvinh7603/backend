package com.vinhnq.api.content.domain;

import java.time.Instant;

/** One override row; a null field inherits (language row → shared row → Markdown frontmatter → published). */
public record StatusOverride(ContentType type, String slug, String lang, Visibility status, Boolean featured,
		Instant publishAt, Access access, Instant updatedAt, String updatedByEmail) {
}
