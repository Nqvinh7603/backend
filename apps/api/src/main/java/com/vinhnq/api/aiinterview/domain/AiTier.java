package com.vinhnq.api.aiinterview.domain;

/**
 * The plan a session runs under: FREE (2 questions, free-access questions only, no follow-up answers), PRO, MAX (staff
 * with the Pro bypass count as MAX). Graded answers per day live in config ({@code app.ai.answers-per-day}).
 */
public enum AiTier {

	FREE, PRO, MAX;

	public static AiTier of(boolean bypass, boolean max, boolean pro) {
		if (bypass || max) {
			return MAX;
		}
		return pro ? PRO : FREE;
	}

	/** Free members only get questions everyone can read; Pro and Max read every published question. */
	public boolean readsPaidQuestions() {
		return this != FREE;
	}

	/** Answering the follow-up question is a Pro perk (Free members see it, with an upsell). */
	public boolean answersFollowUps() {
		return this != FREE;
	}

}
