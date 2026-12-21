package com.vinhnq.api.aiinterview.domain;

import com.vinhnq.api.content.domain.Access;

/**
 * The member behind an AI call: the {@link AiTier} sets quotas, {@code maxQuestions} says whether Max-only questions
 * (access max) are readable (Max, staff, or paid Pro bought before the cutoff). A question the reader cannot read never
 * reaches the model: no reference answer for grading, no excerpt for Otto.
 */
public record AiReader(AiTier tier, boolean maxQuestions) {

	public boolean reads(Access access) {
		return access.readableBy(tier.readsPaidQuestions(), maxQuestions);
	}

}
