package com.vinhnq.api.leveltest.application;

import java.util.List;

/**
 * What the member's latest finished level test says to study: its level ({@code junior | middle | senior}, null when
 * not graded) and the interview topics of the areas not all right, weakest area first.
 */
public record WeakSpots(String level, List<String> weakTopics) {

	public WeakSpots {
		weakTopics = List.copyOf(weakTopics);
	}

}
