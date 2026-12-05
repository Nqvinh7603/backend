package com.vinhnq.api.activation.domain;

import java.util.Locale;

/**
 * The three first steps of a new member: (a) learn one interview answer (a card in the progress store), (b) run the
 * examples of any exercise, (c) play a simulation to its last step.
 */
public enum OnboardingStep {

	ANSWER, CODE, SIMULATION;

	public String key() {
		return name().toLowerCase(Locale.ROOT);
	}

}
