package com.vinhnq.api.contribution.domain;

import com.vinhnq.api.shared.domain.InvalidInputException;

/**
 * A submission; level and answer only make sense for a QUESTION or POST. A program submission carries the accepted
 * {@code termsVersion}, a {@code topic} (required for a QUESTION), an optional {@code context} ("where were you
 * asked this") and a {@code creditName} (null = anonymous); a POST is only accepted through the program.
 */
public record NewContribution(ContributionType type, String postSlug, String locale, String title, String body,
		String level, String answer, String topic, String context, String creditName, String termsVersion) {

	public static final int MAX_PER_DAY = 10;

	public NewContribution {
		if (type == ContributionType.FEEDBACK && (level != null || answer != null)) {
			throw new InvalidInputException("level and answer are only allowed for QUESTION");
		}
		if (termsVersion == null && type == ContributionType.POST) {
			throw new InvalidInputException("A post is submitted through the contributor program");
		}
		if (termsVersion != null) {
			if (type == ContributionType.FEEDBACK) {
				throw new InvalidInputException("The contributor program takes a QUESTION or a POST");
			}
			if (type == ContributionType.QUESTION && (topic == null || topic.isBlank())) {
				throw new InvalidInputException("topic is required for a question");
			}
			int max = type == ContributionType.POST ? ContributorProgram.MAX_POST_BODY
					: ContributorProgram.MAX_QUESTION_BODY;
			if (body == null || body.isBlank() || body.length() > max) {
				throw new InvalidInputException("body must be 1-" + max + " characters");
			}
			topic = topic == null || topic.isBlank() ? null : topic;
			creditName = creditName == null || creditName.isBlank() ? null : creditName.strip();
			context = context == null || context.isBlank() ? null : context.strip();
		}
	}

	/** The older under-post feedback / suggestion (no program fields). */
	public static NewContribution underPost(ContributionType type, String postSlug, String locale, String title,
			String body, String level, String answer) {
		return new NewContribution(type, postSlug, locale, title, body, level, answer, null, null, null, null);
	}

	public boolean isProgram() {
		return termsVersion != null;
	}

}
