package com.vinhnq.api.contribution.domain;

import com.vinhnq.api.shared.domain.InvalidInputException;

/** A submission; level and answer only make sense for a QUESTION. */
public record NewContribution(ContributionType type, String postSlug, String locale, String title, String body,
		String level, String answer) {

	public static final int MAX_PER_DAY = 10;

	public NewContribution {
		if (type != ContributionType.QUESTION && (level != null || answer != null)) {
			throw new InvalidInputException("level and answer are only allowed for QUESTION");
		}
	}

}
