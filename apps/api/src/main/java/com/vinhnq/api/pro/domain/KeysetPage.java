package com.vinhnq.api.pro.domain;

import java.util.List;
import java.util.function.Function;

/** A keyset page: {@code nextCursor} is null on the last page. */
public record KeysetPage<T>(List<T> items, String nextCursor) {

	public static final int SIZE = 20;

	public <R> KeysetPage<R> map(Function<T, R> mapper) {
		return new KeysetPage<>(items.stream().map(mapper).toList(), nextCursor);
	}

	/** {@code rows} was fetched with one row more than {@code size}; the extra row only says another page exists. */
	public static <T> KeysetPage<T> of(List<T> rows, int size, Function<T, Object> cursorOf) {
		if (rows.size() <= size) {
			return new KeysetPage<>(List.copyOf(rows), null);
		}
		List<T> page = List.copyOf(rows.subList(0, size));
		return new KeysetPage<>(page, String.valueOf(cursorOf.apply(page.getLast())));
	}

	/** A numeric id cursor, or null; anything else is invalid input. */
	public static Long idCursor(String cursor) {
		if (cursor == null || cursor.isBlank()) {
			return null;
		}
		try {
			return Long.parseLong(cursor);
		}
		catch (NumberFormatException ex) {
			throw new com.vinhnq.api.shared.domain.InvalidInputException("Invalid cursor");
		}
	}

}
