package com.vinhnq.api.board.application;

import com.vinhnq.api.board.domain.BoardLimits;
import com.vinhnq.api.shared.domain.InvalidInputException;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;

/** Field checks shared by the board services; every failure is a 400 {@code invalid_input} naming the field. */
final class Inputs {

	private Inputs() {
	}

	/** Required single-line text: stripped, 1..max characters. */
	static String text(String raw, int max, String field) {
		String value = raw == null ? "" : raw.strip();
		if (value.isEmpty() || value.length() > max) {
			throw new InvalidInputException(field + " must be 1 to " + max + " characters");
		}
		return value;
	}

	/** Optional text (may be empty): at most max characters, kept as typed apart from trailing blanks. */
	static String optional(String raw, int max, String field) {
		String value = raw == null ? "" : raw.stripTrailing();
		if (value.length() > max) {
			throw new InvalidInputException(field + " must be at most " + max + " characters");
		}
		return value;
	}

	static String boardColor(String raw) {
		if (raw == null || !BoardLimits.BOARD_COLORS.contains(raw)) {
			throw new InvalidInputException("Unknown board color");
		}
		return raw;
	}

	static String labelColor(String raw) {
		if (raw == null || !BoardLimits.LABEL_COLORS.contains(raw)) {
			throw new InvalidInputException("Unknown label color");
		}
		return raw;
	}

	/** ISO date (2026-12-31) or null / blank for none. */
	static LocalDate date(String raw, String field) {
		if (raw == null || raw.isBlank()) {
			return null;
		}
		try {
			return LocalDate.parse(raw.strip());
		}
		catch (DateTimeParseException ex) {
			throw new InvalidInputException(field + " must be a date like 2026-12-31");
		}
	}

	static int index(Integer raw) {
		if (raw == null || raw < 0) {
			throw new InvalidInputException("index must be 0 or more");
		}
		return raw;
	}

}
