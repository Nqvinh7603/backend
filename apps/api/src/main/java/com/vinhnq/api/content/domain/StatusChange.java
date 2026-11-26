package com.vinhnq.api.content.domain;

import com.vinhnq.api.shared.domain.InvalidInputException;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;

/** The same change applied to many items (bulk action) in one language scope. */
public record StatusChange(List<ContentKey> items, String lang, Field<Visibility> status, Field<Boolean> featured,
		Field<Instant> publishAt, Field<Access> access) {

	public static final int MAX_ITEMS = 200;

	public StatusChange {
		lang = Lang.require(lang);
		items = List.copyOf(new LinkedHashSet<>(items == null ? List.of() : items));
		status = status == null ? Field.keep() : status;
		featured = featured == null ? Field.keep() : featured;
		publishAt = publishAt == null ? Field.keep() : publishAt;
		access = access == null ? Field.keep() : access;
		ContentRules.check(items, status, featured, publishAt, access);
	}

	public StatusChange(List<ContentKey> items, String lang, Field<Visibility> status, Field<Boolean> featured,
			Field<Instant> publishAt) {
		this(items, lang, status, featured, publishAt, Field.keep());
	}

	public boolean isEmpty() {
		return !status.present() && !featured.present() && !publishAt.present() && !access.present();
	}

	/** What the audit row records: only the fields this change touched ("inherit" for cleared ones). */
	public Map<String, Object> auditDetail() {
		Map<String, Object> detail = new LinkedHashMap<>();
		detail.put("lang", lang);
		if (status.present()) {
			detail.put("status", status.value() == null ? "inherit" : status.value().key());
		}
		if (featured.present()) {
			detail.put("featured", featured.value() == null ? "inherit" : featured.value());
		}
		if (publishAt.present()) {
			detail.put("publishAt", publishAt.value() == null ? "inherit" : publishAt.value().toString());
		}
		if (access.present()) {
			detail.put("access", access.value() == null ? "inherit" : access.value().key());
		}
		return detail;
	}

	static void requireItems(List<ContentKey> items) {
		if (items.isEmpty()) {
			throw new InvalidInputException("Choose at least one item");
		}
		if (items.size() > MAX_ITEMS) {
			throw new InvalidInputException("At most " + MAX_ITEMS + " items per change");
		}
	}

}
