package com.vinhnq.api.course.domain;

import java.util.List;

/**
 * A course sold once and kept forever ({@code planCode} in the price list), or free for members when it has no plan. {@code includedPlans}: Max plans whose paid
 * period also opens it while it runs. {@code plannedChapters}: how many chapters it will have once finished.
 */
public record Course(String slug, String title, String planCode, int listPriceVnd, List<String> includedPlans,
		int plannedChapters) {

	/** The e-wallet course. */
	public static final String EWALLET = "ewallet";

	public Course {
		includedPlans = List.copyOf(includedPlans);
	}

	/** Not sold: any member who joins reads all of it. */
	public boolean free() {
		return planCode == null;
	}

}
