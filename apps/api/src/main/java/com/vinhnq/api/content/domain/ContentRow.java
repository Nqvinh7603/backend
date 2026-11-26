package com.vinhnq.api.content.domain;

import java.util.Map;

/** One row of the admin table: the Markdown metadata plus the shared and per-language overrides. */
public record ContentRow(CatalogItem item, StatusOverride shared, Map<String, StatusOverride> languages) {

	public ContentRow {
		languages = Map.copyOf(languages);
	}

}
