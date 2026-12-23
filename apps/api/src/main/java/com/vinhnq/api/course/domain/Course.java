package com.vinhnq.api.course.domain;

import java.util.List;

/**
 * A course sold once and kept forever ({@code planCode} in the price list). {@code includedPlans}: Max plans whose paid
 * period also opens it while it runs. {@code plannedChapters}: how many chapters it will have once finished.
 */
public record Course(String slug, String title, String planCode, int listPriceVnd, List<String> includedPlans,
		int plannedChapters) {

	/** The e-wallet course, the only one so far. */
	public static final String EWALLET = "ewallet";

	public Course {
		includedPlans = List.copyOf(includedPlans);
	}

}
