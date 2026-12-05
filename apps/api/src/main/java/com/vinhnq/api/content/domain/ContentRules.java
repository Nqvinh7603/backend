package com.vinhnq.api.content.domain;

import com.vinhnq.api.shared.domain.InvalidInputException;
import java.time.Instant;
import java.util.List;

/** Rules of a status change that do not need the database. */
public final class ContentRules {

	private ContentRules() {
	}

	static void check(List<ContentKey> items, Field<Visibility> status, Field<Boolean> featured,
			Field<Instant> publishAt, Field<Access> access) {
		StatusChange.requireItems(items);
		if (!status.present() && !featured.present() && !publishAt.present() && !access.present()) {
			throw new InvalidInputException("Nothing to change");
		}
		// Only posts are listed as "featured" (home, library); questions have no such place.
		if (Boolean.TRUE.equals(featured.value()) && items.stream().anyMatch(k -> k.type() != ContentType.POST)) {
			throw new InvalidInputException("Only posts can be featured");
		}
		// A schedule publishes the item at that time; a hidden item has nothing to publish.
		if (status.value() == Visibility.HIDDEN && publishAt.value() != null) {
			throw new InvalidInputException("A hidden item cannot be scheduled; choose published or members-only");
		}
	}

	/** Effective access: override, else frontmatter, else pro for a question and free for a post. */
	public static Access effectiveAccess(ContentType type, Access override, Access frontmatter) {
		return override != null ? override : frontmatter != null ? frontmatter : defaultAccess(type);
	}

	public static Access defaultAccess(ContentType type) {
		return type == ContentType.POST ? Access.FREE : Access.DEFAULT;
	}

	/** Effective status at {@code now}: a future publish time hides the item until then. */
	public static Visibility effective(Visibility status, Instant publishAt, Instant now) {
		Visibility base = status == null ? Visibility.PUBLISHED : status;
		if (base != Visibility.HIDDEN && publishAt != null && publishAt.isAfter(now)) {
			return Visibility.HIDDEN;
		}
		return base;
	}

}
