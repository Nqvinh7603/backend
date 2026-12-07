package com.vinhnq.api.shared.domain;

import java.util.List;
import java.util.function.Function;

/**
 * One page of results; {@code page} is 0-based. Admin tables page by number ({@code ?page=&size=}): {@link #DEFAULT_SIZE}
 * rows unless asked, at most {@link #MAX_SIZE} (the web's "Tất cả" option).
 */
public record PageResult<T>(List<T> items, int page, int size, long total) {

	public static final int DEFAULT_SIZE = 50;

	public static final int MAX_SIZE = 1000;

	/** Row offset of a 0-based page; long so a huge page number cannot overflow. */
	public static long offset(int page, int size) {
		return (long) page * size;
	}

	public <R> PageResult<R> map(Function<T, R> mapper) {
		return new PageResult<>(items.stream().map(mapper).toList(), page, size, total);
	}

}
