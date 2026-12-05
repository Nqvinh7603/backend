package com.vinhnq.api.activation.domain;

import java.time.LocalDate;
import java.util.List;

/**
 * Funnel counts for the admin overview: distinct subjects per event over the last 7 and 30 Vietnam days (staff
 * excluded), the same split by detail, and a per-day series of the last 30 days for sparklines.
 */
public record FunnelReport(List<Row> steps, List<Row> details, List<Day> daily) {

	/** {@code detail} is empty for an event's total. */
	public record Row(String event, String detail, long last7, long last30) {
	}

	public record Day(LocalDate day, String event, long subjects) {
	}

}
