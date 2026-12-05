package com.vinhnq.api.pro.application;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Pro trial for signed-in members without Pro ({@code app.pro.trial.*}), counted per Vietnam day
 * ({@code app.pro.day-zone}) and per distinct item.
 * @param answersPerDay distinct Pro answers (PRO_TRIAL_ANSWERS, default 3)
 * @param codePerDay distinct Pro exercises that may be run / submitted (PRO_TRIAL_CODE, default 3)
 * @param mocksPerDay timed mock interviews (PRO_TRIAL_MOCKS, default 1)
 * @param mockAnswers Pro answers that may be revealed inside that day's mock interview (default 10)
 * @param postsPerDay distinct Pro posts read in full (PRO_TRIAL_POSTS, default 3); pro_only posts never use it
 */
@ConfigurationProperties("app.pro.trial")
public record ProTrialProperties(Integer answersPerDay, Integer codePerDay, Integer mocksPerDay, Integer mockAnswers,
		Integer postsPerDay) {

	public ProTrialProperties {
		answersPerDay = answersPerDay == null ? 3 : Math.max(0, answersPerDay);
		codePerDay = codePerDay == null ? 3 : Math.max(0, codePerDay);
		mocksPerDay = mocksPerDay == null ? 1 : Math.max(0, mocksPerDay);
		mockAnswers = mockAnswers == null ? 10 : Math.max(0, mockAnswers);
		postsPerDay = postsPerDay == null ? 3 : Math.max(0, postsPerDay);
	}

}
