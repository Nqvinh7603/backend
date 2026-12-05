package com.vinhnq.api.pro.domain;

import java.util.Locale;

/**
 * What a Pro trial use unlocks for a member without Pro: a Pro answer, runs of a Pro exercise, a timed mock interview,
 * or a Pro answer revealed inside that day's mock (only after {@link #MOCK} was used the same day).
 */
public enum TrialKind {

	ANSWER, CODE, MOCK, MOCK_ANSWER;

	/** Lower-case key used in responses and funnel details ({@code answer}, {@code code}, {@code mock}…). */
	public String key() {
		return name().toLowerCase(Locale.ROOT);
	}

}
