package com.vinhnq.api.comment.domain;

import java.util.List;
import java.util.function.Function;

/** A keyset page: {@code nextCursor} is null on the last page. */
public record CursorPage<T>(List<T> items, String nextCursor) {

	public <R> CursorPage<R> map(Function<T, R> mapper) {
		return new CursorPage<>(items.stream().map(mapper).toList(), nextCursor);
	}

	/** {@code rows} was fetched with one row more than {@code size}; that extra row only says another page exists. */
	public static <T> CursorPage<T> of(List<T> rows, int size, Function<T, Object> cursorOf) {
		if (rows.size() <= size) {
			return new CursorPage<>(List.copyOf(rows), null);
		}
		List<T> page = List.copyOf(rows.subList(0, size));
		return new CursorPage<>(page, String.valueOf(cursorOf.apply(page.getLast())));
	}

}
