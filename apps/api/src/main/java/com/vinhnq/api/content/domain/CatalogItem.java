package com.vinhnq.api.content.domain;

import com.vinhnq.api.shared.domain.InvalidInputException;
import java.time.Instant;

/**
 * Markdown metadata of one item as the web app pushed it (the web app is the source of truth for content).
 * {@code fm*} fields are the frontmatter defaults that overrides sit on top of; {@code fmAccess} is only kept for
 * questions; {@code level} (junior | mid | senior) too, for the daily challenge's easy weekend pool.
 */
public record CatalogItem(ContentKey key, String titleVi, String titleEn, String group, String groupLabel,
		Instant date, Visibility fmStatus, boolean fmFeatured, Instant fmPublishAt, Access fmAccess, String level) {

	public CatalogItem {
		if (titleVi == null && titleEn == null) {
			throw new InvalidInputException("Catalog item " + key.target() + " has no title");
		}
		group = group == null || group.isBlank() ? "other" : group;
		groupLabel = groupLabel == null || groupLabel.isBlank() ? group : groupLabel;
		date = date == null ? Instant.EPOCH : date;
		fmAccess = key.type() == ContentType.QUESTION ? fmAccess : null;
		level = key.type() == ContentType.QUESTION && level != null && level.matches("junior|mid|senior") ? level : null;
	}

	public String sortTitle() {
		return (titleVi != null ? titleVi : titleEn).toLowerCase(java.util.Locale.ROOT);
	}

}
