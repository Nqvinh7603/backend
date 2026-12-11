package com.vinhnq.api.content.domain;

import com.vinhnq.api.shared.domain.InvalidInputException;
import java.time.Instant;

/**
 * Markdown metadata of one item as the web app pushed it (the web app is the source of truth for content).
 * {@code fm*} fields are the frontmatter defaults that overrides sit on top of; {@code fmAccess} is only kept for
 * questions; {@code level} (junior | mid | senior) too, for the daily challenge's easy weekend pool.
 * {@code quizAnswer} (questions only) is the position 0-3 of the right option of the question's quiz, so the free
 * level test can grade on the server; null when the question has no valid quiz. {@code order} (questions only) is the
 * learning order inside the topic ({@code order:} frontmatter from scripts/interview-subtopics.mjs, easy to hard),
 * used by the interview prep plan; null when not set.
 */
public record CatalogItem(ContentKey key, String titleVi, String titleEn, String group, String groupLabel,
		Instant date, Visibility fmStatus, boolean fmFeatured, Instant fmPublishAt, Access fmAccess, String level,
		Integer quizAnswer, Integer order) {

	public CatalogItem {
		if (titleVi == null && titleEn == null) {
			throw new InvalidInputException("Catalog item " + key.target() + " has no title");
		}
		group = group == null || group.isBlank() ? "other" : group;
		groupLabel = groupLabel == null || groupLabel.isBlank() ? group : groupLabel;
		date = date == null ? Instant.EPOCH : date;
		fmAccess = key.type() == ContentType.QUESTION ? fmAccess : null;
		level = key.type() == ContentType.QUESTION && level != null && level.matches("junior|mid|senior") ? level : null;
		quizAnswer = key.type() == ContentType.QUESTION && quizAnswer != null && quizAnswer >= 0 && quizAnswer <= 3
				? quizAnswer : null;
		order = key.type() == ContentType.QUESTION && order != null && order >= 0 ? order : null;
	}

	public CatalogItem(ContentKey key, String titleVi, String titleEn, String group, String groupLabel, Instant date,
			Visibility fmStatus, boolean fmFeatured, Instant fmPublishAt, Access fmAccess, String level,
			Integer quizAnswer) {
		this(key, titleVi, titleEn, group, groupLabel, date, fmStatus, fmFeatured, fmPublishAt, fmAccess, level,
				quizAnswer, null);
	}

	public CatalogItem(ContentKey key, String titleVi, String titleEn, String group, String groupLabel, Instant date,
			Visibility fmStatus, boolean fmFeatured, Instant fmPublishAt, Access fmAccess, String level) {
		this(key, titleVi, titleEn, group, groupLabel, date, fmStatus, fmFeatured, fmPublishAt, fmAccess, level, null,
				null);
	}

	public String sortTitle() {
		return (titleVi != null ? titleVi : titleEn).toLowerCase(java.util.Locale.ROOT);
	}

}
